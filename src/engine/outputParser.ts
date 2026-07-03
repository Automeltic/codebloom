import {
  GenerationArtifact,
  LintStatus,
  LintError
} from '../types/index.js';

export class OutputParser {
  parseLMResponse(content: string): { code?: string; test?: string; doc?: string } {
    const codeBlock = this.extractCodeBlock(content, 'typescript');
    const jsBlock = this.extractCodeBlock(content, 'javascript');
    const pythonBlock = this.extractCodeBlock(content, 'python');
    const goBlock = this.extractCodeBlock(content, 'go');
    const markdownBlock = this.extractMarkdownBlock(content);

    if (markdownBlock && !codeBlock && !jsBlock && !pythonBlock && !goBlock) {
      return { doc: markdownBlock };
    }

    if (codeBlock) {
      return { code: codeBlock };
    }
    if (jsBlock) {
      return { code: jsBlock };
    }
    if (pythonBlock) {
      return { code: pythonBlock };
    }
    if (goBlock) {
      return { code: goBlock };
    }

    return { code: content.trim() };
  }

  parseStreamingChunk(chunk: string): string {
    return chunk;
  }

  extractCodeBlock(content: string, language?: string): string | null {
    const langPattern = language ? language : '\\w+';
    const regex = new RegExp(`\`\`\`${langPattern}[\\s\\n]([\\s\\S]*?)\`\`\``, 'i');
    const match = content.match(regex);

    if (match && match[1]) {
      return match[1].trim();
    }

    const simpleRegex = /```([\s\S]*?)```/i;
    const simpleMatch = content.match(simpleRegex);
    if (simpleMatch && simpleMatch[1]) {
      return simpleMatch[1].trim();
    }

    return null;
  }

  extractMarkdownBlock(content: string): string | null {
    const match = content.match(/```markdown[\s\n]([\s\S]*?)```/i);
    if (match && match[1]) {
      return match[1].trim();
    }

    if (content.includes('##') || content.includes('**')) {
      const lines = content.split('\n');
      const hasMarkdown = lines.some(line =>
        line.startsWith('#') ||
        line.startsWith('- ') ||
        line.startsWith('* ') ||
        line.includes('|')
      );
      if (hasMarkdown) {
        return content.trim();
      }
    }

    return null;
  }

  parseArtifact(content: string, artifact: GenerationArtifact): Partial<GenerationResult> {
    switch (artifact) {
      case 'test':
        return { test: content };
      case 'doc':
        return { doc: content };
      case 'code':
      default:
        return { code: content };
    }
  }

  createLintStatus(passed: boolean, errors: LintError[] = [], fixed: boolean = false): LintStatus {
    return {
      passed,
      errors,
      fixed
    };
  }

  splitMultipleArtifacts(content: string): { code?: string; test?: string; doc?: string } {
    const result: { code?: string; test?: string; doc?: string } = {};

    const codeMatch = content.match(/```(?:typescript|javascript|tsx|jsx)[\s\n]([\s\S]*?)```/gi);
    if (codeMatch && codeMatch.length > 0) {
      result.code = codeMatch.map(m => {
        const match = m.match(/```(?:typescript|javascript|tsx|jsx)[\s\n]([\s\S]*?)```/i);
        return match ? match[1].trim() : m;
      }).join('\n\n');
    }

    const testMatch = content.match(/```(?:typescript|javascript)[\s]*test[\s\n]([\s\S]*?)```/gi);
    if (testMatch && testMatch.length > 0) {
      result.test = testMatch.map(m => {
        const match = m.match(/```(?:typescript|javascript)[\s]*test[\s\n]([\s\S]*?)```/i);
        return match ? match[1].trim() : m;
      }).join('\n\n');
    }

    const docMatch = content.match(/```markdown[\s\n]([\s\S]*?)```/gi);
    if (docMatch && docMatch.length > 0) {
      result.doc = docMatch.map(m => {
        const match = m.match(/```markdown[\s\n]([\s\S]*?)```/i);
        return match ? match[1].trim() : m;
      }).join('\n\n');
    }

    return result;
  }
}

export const outputParser = new OutputParser();
