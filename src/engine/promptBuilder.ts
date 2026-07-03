import Handlebars from 'handlebars';
import {
  GenerationRequest,
  Language,
  GenerationArtifact,
  PromptTemplate
} from '../types/index.js';

Handlebars.registerHelper('upperFirst', (str: string) => {
  return str.charAt(0).toUpperCase() + str.slice(1);
});

Handlebars.registerHelper('lowerFirst', (str: string) => {
  return str.charAt(0).toLowerCase() + str.slice(1);
});

const codeGenerationTemplate = `Generate a {{language}} function/module based on the following description.

Description: {{description}}

{{#if context}}
Context from existing project files:
{{#each context}}
--- {{path}} ({{type}}) ---
{{content}}
{{/each}}
{{/if}}

{{#if styleGuide}}
Style Guide Requirements:
- Naming convention: Functions should use {{styleGuide.naming.functions}}, Variables should use {{styleGuide.naming.variables}}
- Import style: {{styleGuide.imports.style}}
- Comments: {{#if styleGuide.comments.require}}Required using {{styleGuide.comments.style}} style{{else}}Optional{{/if}}
{{/if}}

{{#if namingConvention}}
Naming Convention: {{namingConvention}}
{{/if}}

Requirements:
- Output must be valid {{language}} code
- Include proper imports and dependencies
- Add error handling
- Include JSDoc/TSDoc comments
- Follow best practices for {{language}}
- Must pass ESLint/Prettier validation

Generate only the code implementation, properly formatted in a code block.`;

const testGenerationTemplate = `Generate {{language}} unit tests based on the following description.

Description: {{description}}

{{#if context}}
Related source code to test:
{{#each context}}
--- {{path}} ({{type}}) ---
{{content}}
{{/each}}
{{/if}}

Requirements:
- Use {{testFramework}} testing framework
- Cover happy path scenarios
- Cover edge cases and error states
- Include descriptive test names
- Use proper assertions
- Follow testing best practices for {{language}}

Generate only the test code, properly formatted in a code block.`;

const docGenerationTemplate = `Generate Markdown documentation based on the following description.

Description: {{description}}

{{#if context}}
Related source code to document:
{{#each context}}
--- {{path}} ({{type}}) ---
{{content}}
{{/each}}
{{/if}}

Requirements:
- Include API documentation with parameters and return types
- Add usage examples with code snippets
- Include parameter tables
- Add remarks or notes where appropriate
- Follow Markdown best practices

Generate only the documentation in Markdown format.`;

export class PromptBuilder {
  private templates: Map<string, HandlebarsTemplateDelegate> = new Map();

  constructor() {
    this.templates.set('code', Handlebars.compile(codeGenerationTemplate));
    this.templates.set('test', Handlebars.compile(testGenerationTemplate));
    this.templates.set('doc', Handlebars.compile(docGenerationTemplate));
  }

  buildPrompt(request: GenerationRequest, artifact: GenerationArtifact = 'code'): string {
    const template = this.templates.get(artifact) || this.templates.get('code')!;

    const testFramework = this.getTestFramework(request.language);

    const context = request.context?.map(file => ({
      path: file.path,
      content: this.truncateContent(file.content),
      type: file.type
    })) || [];

    return template({
      description: request.description,
      language: this.getLanguageName(request.language),
      context: context.length > 0 ? context : undefined,
      styleGuide: request.styleGuide,
      namingConvention: request.namingConvention,
      testFramework
    });
  }

  buildFromTemplate(template: PromptTemplate, variables: Record<string, string>): string {
    const compiled = Handlebars.compile(template.template);
    return compiled(variables);
  }

  private getLanguageName(language: Language): string {
    const names: Record<Language, string> = {
      typescript: 'TypeScript',
      javascript: 'JavaScript',
      python: 'Python',
      go: 'Go'
    };
    return names[language];
  }

  private getTestFramework(language: Language): string {
    const frameworks: Record<Language, string> = {
      typescript: 'Jest',
      javascript: 'Jest',
      python: 'pytest',
      go: 'testing package'
    };
    return frameworks[language];
  }

  private truncateContent(content: string, maxLength: number = 2000): string {
    if (content.length <= maxLength) return content;
    return content.substring(0, maxLength) + '\n... (truncated)';
  }
}

export const promptBuilder = new PromptBuilder();
