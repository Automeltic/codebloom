export interface ProjectConfig {
  lm: LMConfig;
  output: OutputConfig;
  lint: LintConfig;
  plugins: PluginConfig;
  logging: LoggingConfig;
  cache: CacheConfig;
  telemetry: TelemetryConfig;
}

export interface LMConfig {
  provider: 'openai' | 'anthropic' | 'ollama';
  openai?: OpenAIConfig;
  anthropic?: AnthropicConfig;
  ollama?: OllamaConfig;
}

export interface OpenAIConfig {
  apiKey: string;
  model: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AnthropicConfig {
  apiKey: string;
  model: string;
  temperature?: number;
  maxTokens?: number;
}

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  temperature?: number;
}

export interface OutputConfig {
  directory: string;
  defaultLanguage: Language;
  dryRun: boolean;
  clipboard: boolean;
  format: 'typescript' | 'javascript' | 'python' | 'go';
}

export interface LintConfig {
  autoFix: boolean;
  eslintConfig?: string;
  prettierConfig?: string;
}

export interface PluginConfig {
  directory: string;
  enabled: string[];
}

export interface LoggingConfig {
  level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  pretty: boolean;
}

export interface CacheConfig {
  enabled: boolean;
  ttl: number;
}

export interface TelemetryConfig {
  enabled: boolean;
}

export type Language = 'typescript' | 'javascript' | 'python' | 'go';

export type NamingConvention = 'camelCase' | 'PascalCase' | 'snake_case' | 'kebab-case';

export type GenerationArtifact = 'code' | 'test' | 'doc';

export interface GenerationRequest {
  description: string;
  language: Language;
  context?: ContextFile[];
  styleGuide?: StyleGuide;
  namingConvention?: NamingConvention;
  artifact?: GenerationArtifact;
}

export interface ContextFile {
  path: string;
  content: string;
  type: 'interface' | 'type' | 'class' | 'function' | 'module' | 'other';
}

export interface StyleGuide {
  naming: NamingConventionConfig;
  imports: ImportConfig;
  comments: CommentConfig;
}

export interface NamingConventionConfig {
  functions: NamingConvention;
  variables: NamingConvention;
  classes: NamingConvention;
  interfaces: NamingConvention;
  types: NamingConvention;
}

export interface ImportConfig {
  style: 'named' | 'default' | 'namespace';
  order: string[];
}

export interface CommentConfig {
  require: boolean;
  style: 'jsdoc' | 'tsdoc' | 'block';
}

export interface GenerationResult {
  code?: string;
  test?: string;
  doc?: string;
  lintStatus: LintStatus;
  metadata: GenerationMetadata;
}

export interface LintStatus {
  passed: boolean;
  errors: LintError[];
  fixed: boolean;
}

export interface LintError {
  line: number;
  column: number;
  rule: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface GenerationMetadata {
  model: string;
  tokensUsed: number;
  generationTimeMs: number;
  cached: boolean;
}

export interface PluginManifest {
  name: string;
  version: string;
  description: string;
  author?: string;
  hooks: HookDeclaration[];
  configSchema?: Record<string, unknown>;
}

export interface HookDeclaration {
  name: HookName;
  description: string;
}

export type HookName = 'preprocessPrompt' | 'postprocessOutput' | 'enforceStyle' | 'ciHook';

export interface PluginHooks {
  preprocessPrompt?: PreprocessPromptHook;
  postprocessOutput?: PostprocessOutputHook;
  enforceStyle?: EnforceStyleHook;
  ciHook?: CiHookHook;
}

export type PreprocessPromptHook = (
  prompt: string,
  context: PromptContext
) => Promise<PromptContextResult>;

export interface PromptContext {
  request: GenerationRequest;
  config: ProjectConfig;
  projectFiles: ContextFile[];
}

export interface PromptContextResult {
  prompt: string;
  context?: PromptContext;
}

export type PostprocessOutputHook = (
  result: GenerationResult,
  context: PromptContext
) => Promise<GenerationResult>;

export type EnforceStyleHook = (
  code: string,
  config: StyleGuide,
  language: Language
) => Promise<EnforceStyleResult>;

export interface EnforceStyleResult {
  code: string;
  changes: StyleChange[];
}

export interface StyleChange {
  type: 'naming' | 'import' | 'format';
  original: string;
  modified: string;
  reason: string;
}

export type CiHookHook = (
  context: CiHookContext
) => Promise<CiHookResult>;

export interface CiHookContext {
  command: string;
  args: string[];
  env: Record<string, string>;
  cwd: string;
}

export interface CiHookResult {
  success: boolean;
  output?: string;
  error?: string;
}

export interface PromptTemplate {
  id: string;
  name: string;
  description: string;
  template: string;
  language: Language;
  artifact: GenerationArtifact;
  variables: string[];
}

export interface CacheEntry {
  id: number;
  descriptionHash: string;
  language: string;
  contextHash: string;
  result: string;
  createdAt: string;
  ttlSeconds: number;
}

export interface PluginEntry {
  id: number;
  name: string;
  version: string;
  path: string;
  hooks: string;
  enabled: number;
  installedAt: string;
}

export interface PromptTemplateEntry {
  id: number;
  pluginId: number;
  name: string;
  description: string;
  template: string;
  language: string;
  uniqueName: string;
}

export enum GenerationState {
  Idle = 'idle',
  LoadingConfig = 'loading_config',
  BuildingPrompt = 'building_prompt',
  CallingLM = 'calling_lm',
  ParsingOutput = 'parsing_output',
  Linting = 'linting',
  WritingOutput = 'writing_output',
  Done = 'done',
  Error = 'error'
}
