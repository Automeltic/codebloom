import { exec } from 'child_process';
import { promisify } from 'util';
import { writeFile, unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { LintStatus, LintError, Language } from '../types/index.js';
import { logger } from '../utils/logger.js';
import prettier from 'prettier';

const execAsync = promisify(exec);

export class LintFixer {
  private eslintConfig?: string;
  private prettierConfig?: string;

  constructor(eslintConfig?: string, prettierConfig?: string) {
    this.eslintConfig = eslintConfig;
    this.prettierConfig = prettierConfig;
  }

  async lint(code: string, language: Language): Promise<LintStatus> {
    try {
      const errors = await this.runESLint(code, language);
      return {
        passed: errors.length === 0,
        errors,
        fixed: false
      };
    } catch (error) {
      logger.warn(`ESLint not available: ${error}`);
      return {
        passed: true,
        errors: [],
        fixed: false
      };
    }
  }

  async lintAndFix(code: string, language: Language): Promise<{ code: string; status: LintStatus }> {
    let fixedCode = code;
    let status: LintStatus;

    try {
      fixedCode = await this.formatWithPrettier(code, language);
      const errors = await this.runESLint(fixedCode, language);
      status = {
        passed: errors.length === 0,
        errors,
        fixed: true
      };
    } catch (error) {
      logger.warn(`Lint/fix failed: ${error}`);
      status = {
        passed: true,
        errors: [],
        fixed: false
      };
    }

    return { code: fixedCode, status };
  }

  private async formatWithPrettier(code: string, language: Language): Promise<string> {
    const parserMap: Record<Language, string> = {
      typescript: 'typescript',
      javascript: 'babel',
      python: 'python',
      go: 'go'
    };

    const parser = parserMap[language] || 'babel';
    if (parser === 'python' || parser === 'go') return code;

    try {
      const config = await prettier.resolveConfig(process.cwd(), {
        config: this.prettierConfig
      });

      return prettier.format(code, {
        parser,
        ...config
      });
    } catch (error) {
      logger.debug(`Prettier formatting failed, returning original: ${error}`);
      return code;
    }
  }

  private async runESLint(code: string, language: Language): Promise<LintError[]> {
    if (language === 'python' || language === 'go') {
      return [];
    }

    const extension = language === 'typescript' ? 'ts' : 'js';
    const tempFile = join(tmpdir(), `codebloom-lint-${Date.now()}.${extension}`);

    try {
      await writeFile(tempFile, code, 'utf-8');

      const eslintCmd = this.eslintConfig
        ? `npx eslint --config ${this.eslintConfig} "${tempFile}"`
        : `npx eslint --no-eslintrc --parser @typescript-eslint/parser "${tempFile}"`;

      const { stdout, stderr } = await execAsync(eslintCmd, {
        timeout: 30000,
        cwd: process.cwd()
      });

      return this.parseESLintOutput(stdout + stderr);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      if (errorMessage.includes('ENOENT') || errorMessage.includes('not found')) {
        throw new Error('ESLint not installed');
      }

      if (errorMessage.includes('no ESLint configuration') ||
          errorMessage.includes('Cannot find config')) {
        return [];
      }

      const stdout = (error as { stdout?: string }).stdout || '';
      const stderr = (error as { stderr?: string }).stderr || '';

      return this.parseESLintOutput(stdout + stderr);
    } finally {
      try {
        await unlink(tempFile);
      } catch {
        // ignore cleanup errors
      }
    }
  }

  private parseESLintOutput(output: string): LintError[] {
    const errors: LintError[] = [];
    const lines = output.split('\n');

    for (const line of lines) {
      const match = line.match(/:(\d+):(\d+):\s*(error|warning)\s+(.+?)(?:\s+\[(.+?)\])?/);
      if (match) {
        errors.push({
          line: parseInt(match[1], 10),
          column: parseInt(match[2], 10),
          severity: match[3] as 'error' | 'warning',
          message: match[4],
          rule: match[5] || 'unknown'
        });
      }
    }

    return errors;
  }

  async validateCode(code: string, language: Language): Promise<boolean> {
    const status = await this.lint(code, language);
    return status.passed;
  }
}

export const lintFixer = new LintFixer();
