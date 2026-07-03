import vm from 'vm';
import { readFile } from 'fs/promises';
import { join } from 'path';
import {
  PluginManifest,
  PluginHooks,
  PromptContext,
  GenerationResult,
  StyleGuide,
  Language,
  EnforceStyleResult,
  CiHookContext,
  CiHookResult
} from '../types/index.js';
import { logger } from '../utils/logger.js';
import { getInstalledPlugins, getPromptTemplates } from '../db/index.js';

export class PluginLoader {
  private loadedPlugins: Map<string, PluginHooks> = new Map();
  private manifests: Map<string, PluginManifest> = new Map();

  async loadPlugins(pluginDirs: string[] = []): Promise<void> {
    const installedPlugins = getInstalledPlugins();

    for (const plugin of installedPlugins) {
      try {
        await this.loadPlugin(plugin.path, plugin.name);
      } catch (error) {
        logger.warn(`Failed to load plugin ${plugin.name}: ${error}`);
      }
    }

    for (const dir of pluginDirs) {
      try {
        await this.loadPluginFromDirectory(dir);
      } catch (error) {
        logger.warn(`Failed to load plugins from ${dir}: ${error}`);
      }
    }

    logger.info(`Loaded ${this.loadedPlugins.size} plugins`);
  }

  async loadPlugin(pluginPath: string, name?: string): Promise<PluginHooks> {
    if (this.loadedPlugins.has(name || pluginPath)) {
      return this.loadedPlugins.get(name || pluginPath)!;
    }

    try {
      const manifest = await this.loadManifest(pluginPath);
      const hooks = await this.importPlugin(pluginPath);

      this.loadedPlugins.set(manifest.name, hooks);
      this.manifests.set(manifest.name, manifest);

      logger.debug(`Loaded plugin: ${manifest.name}@${manifest.version}`);
      return hooks;
    } catch (error) {
      logger.error(`Failed to load plugin from ${pluginPath}: ${error}`);
      throw error;
    }
  }

  private async loadManifest(pluginPath: string): Promise<PluginManifest> {
    const manifestPath = join(pluginPath, 'codebloom-plugin.json');
    const content = await readFile(manifestPath, 'utf-8');
    return JSON.parse(content) as PluginManifest;
  }

  private async importPlugin(pluginPath: string): Promise<PluginHooks> {
    const modulePath = join(pluginPath, 'index.js');
    const module = await import(modulePath);

    const hooks: PluginHooks = {};

    if (typeof module.preprocessPrompt === 'function') {
      hooks.preprocessPrompt = module.preprocessPrompt;
    }
    if (typeof module.postprocessOutput === 'function') {
      hooks.postprocessOutput = module.postprocessOutput;
    }
    if (typeof module.enforceStyle === 'function') {
      hooks.enforceStyle = module.enforceStyle;
    }
    if (typeof module.ciHook === 'function') {
      hooks.ciHook = module.ciHook;
    }

    return hooks;
  }

  private async loadPluginFromDirectory(dir: string): Promise<void> {
    const { readdir, stat } = await import('fs/promises');

    let entries;
    try {
      entries = await readdir(dir);
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = join(dir, entry);
      const statResult = await stat(fullPath);

      if (statResult.isDirectory()) {
        try {
          await this.loadPlugin(fullPath, entry);
        } catch {}
      }
    }
  }

  getPlugin(name: string): PluginHooks | undefined {
    return this.loadedPlugins.get(name);
  }

  getPluginManifest(name: string): PluginManifest | undefined {
    return this.manifests.get(name);
  }

  getAllPlugins(): PluginHooks[] {
    return Array.from(this.loadedPlugins.values());
  }

  async executePreprocessPrompt(
    prompt: string,
    context: PromptContext
  ): Promise<{ prompt: string; context: PromptContext }> {
    let result = { prompt, context };

    for (const [, hooks] of this.loadedPlugins) {
      if (hooks.preprocessPrompt) {
        try {
          result = await hooks.preprocessPrompt(result.prompt, result.context);
        } catch (error) {
          logger.warn(`preprocessPrompt hook failed: ${error}`);
        }
      }
    }

    return result;
  }

  async executePostprocessOutput(
    result: GenerationResult,
    context: PromptContext
  ): Promise<GenerationResult> {
    let currentResult = result;

    for (const [, hooks] of this.loadedPlugins) {
      if (hooks.postprocessOutput) {
        try {
          currentResult = await hooks.postprocessOutput(currentResult, context);
        } catch (error) {
          logger.warn(`postprocessOutput hook failed: ${error}`);
        }
      }
    }

    return currentResult;
  }

  async executeEnforceStyle(
    code: string,
    config: StyleGuide,
    language: Language
  ): Promise<EnforceStyleResult> {
    let result = { code, changes: [] };

    for (const [, hooks] of this.loadedPlugins) {
      if (hooks.enforceStyle) {
        try {
          result = await hooks.enforceStyle(result.code, config, language);
        } catch (error) {
          logger.warn(`enforceStyle hook failed: ${error}`);
        }
      }
    }

    return result;
  }

  async executeCiHook(context: CiHookContext): Promise<CiHookResult> {
    let lastResult: CiHookResult = { success: true };

    for (const [, hooks] of this.loadedPlugins) {
      if (hooks.ciHook) {
        try {
          lastResult = await hooks.ciHook(context);
          if (!lastResult.success) {
            return lastResult;
          }
        } catch (error) {
          logger.warn(`ciHook failed: ${error}`);
          return {
            success: false,
            error: String(error)
          };
        }
      }
    }

    return lastResult;
  }

  async sandboxExecute(code: string, context: Record<string, unknown> = {}): Promise<unknown> {
    const sandbox = {
      console: {
        log: () => {},
        error: () => {},
        warn: () => {}
      },
      ...context
    };

    return vm.runInNewContext(code, sandbox, {
      timeout: 5000
    });
  }

  unloadPlugin(name: string): void {
    this.loadedPlugins.delete(name);
    this.manifests.delete(name);
    logger.info(`Unloaded plugin: ${name}`);
  }

  unloadAll(): void {
    this.loadedPlugins.clear();
    this.manifests.clear();
    logger.debug('All plugins unloaded');
  }
}

export const pluginLoader = new PluginLoader();
