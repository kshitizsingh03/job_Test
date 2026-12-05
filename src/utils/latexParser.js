/**
 * Lightweight LaTeX resume validator and parser for the Overleaf-style preview.
 * Validates brace balance and \begin{document}...\end{document}, returning
 * line-numbered errors if invalid, or structured sections with clickable \href links.
 */

export function validateLatex(source, filename = 'main.tex') {
  const lines = source.split('\n');
  let braceDepth = 0;
  let lastOpenLine = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const commentIdx = line.indexOf('%');
    const code = commentIdx >= 0 ? line.slice(0, commentIdx) : line;

    for (let j = 0; j < code.length; j++) {
      if (code[j] === '{' && code[j - 1] !== '\\') {
        if (braceDepth === 0) lastOpenLine = i + 1;
        braceDepth++;
      } else if (code[j] === '}' && code[j - 1] !== '\\') {
        braceDepth--;
        if (braceDepth < 0) {
          return {
            ok: false,
            line: i + 1,
            file: filename,
            message: `Unexpected closing brace "}" on line ${i + 1} in ${filename}.`,
          };
        }
      }
    }
  }

  if (braceDepth > 0) {
    return {
      ok: false,
      line: lastOpenLine,
      file: filename,
      message: `Unclosed opening brace "{" starting near line ${lastOpenLine} in ${filename}.`,
    };
  }

  if (filename === 'main.tex') {
    if (source.includes('\\begin{document}') && !source.includes('\\end{document}')) {
      return {
        ok: false,
        line: lines.length,
        file: filename,
        message: `Missing \\end{document} at end of ${filename}.`,
      };
    }
  }

  return { ok: true };
}

/**
 * Extracts balanced brace groups starting from a command like \header{...}{...}
 */
function extractCommandArgs(line, cmd) {
  const idx = line.indexOf(cmd);
  if (idx === -1) return null;
  let pos = idx + cmd.length;
  const args = [];

  while (pos < line.length) {
    while (pos < line.length && line[pos] === ' ') pos++;
    if (line[pos] !== '{') break;
    pos++;
    let depth = 1;
    let start = pos;
    while (pos < line.length && depth > 0) {
      if (line[pos] === '{' && line[pos - 1] !== '\\') depth++;
      else if (line[pos] === '}' && line[pos - 1] !== '\\') depth--;
      pos++;
    }
    args.push(line.slice(start, pos - 1));
  }
  return args;
}

/**
 * Parses \href{url}{label} segments into text/link tokens for React rendering.
 */
export function parseInlineLinks(text) {
  if (!text) return [];
  const tokens = [];
  const regex = /\\href\{([^}]+)\}\{([^}]+)\}/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: cleanLatexText(text.slice(lastIndex, match.index)) });
    }
    tokens.push({ type: 'link', url: match[1], label: cleanLatexText(match[2]) });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: cleanLatexText(text.slice(lastIndex)) });
  }
  return tokens;
}

function cleanLatexText(str) {
  return str
    .replace(/--/g, '–')
    .replace(/\\&/g, '&')
    .replace(/\\%/g, '%')
    .replace(/\\textbf\{([^}]+)\}/g, '$1')
    .replace(/\\textit\{([^}]+)\}/g, '$1');
}

export function parseResumeDocument(files) {
  const mainTex = files['main.tex'] || '';
  const projectsTex = files['projects.tex'] || '';

  // Expand \input{projects.tex}
  const expanded = mainTex.replace('\\input{projects.tex}', projectsTex);
  const lines = expanded.split('\n');

  const doc = {
    header: null,
    sections: [],
  };

  let currentSection = null;
  let currentBlock = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%')) continue;

    if (line.startsWith('\\header')) {
      const args = extractCommandArgs(line, '\\header');
      if (args && args.length >= 5) {
        doc.header = {
          name: args[0],
          location: args[1],
          phone: args[2],
          email: args[3],
          links: args[4],
        };
      }
      continue;
    }

    if (line.startsWith('\\section')) {
      const args = extractCommandArgs(line, '\\section');
      if (args && args[0]) {
        currentSection = { title: args[0], items: [] };
        doc.sections.push(currentSection);
        currentBlock = null;
      }
      continue;
    }

    if (!currentSection) continue;

    if (line.startsWith('\\summary')) {
      const args = extractCommandArgs(line, '\\summary');
      if (args && args[0]) {
        currentSection.items.push({ type: 'paragraph', text: args[0] });
      }
    } else if (line.startsWith('\\edu')) {
      const args = extractCommandArgs(line, '\\edu');
      if (args && args.length >= 4) {
        currentSection.items.push({
          type: 'entry',
          title: args[0],
          right: args[1],
          subtitle: args[2],
          meta: args[3],
          bullets: [],
        });
      }
    } else if (line.startsWith('\\skills')) {
      const args = extractCommandArgs(line, '\\skills');
      if (args && args.length >= 2) {
        currentSection.items.push({
          type: 'skill_row',
          label: args[0],
          value: args[1],
        });
      }
    } else if (line.startsWith('\\project')) {
      const args = extractCommandArgs(line, '\\project');
      if (args && args.length >= 3) {
        currentBlock = {
          type: 'entry',
          title: args[0],
          subtitle: args[1],
          links: args[2],
          bullets: [],
        };
        currentSection.items.push(currentBlock);
      }
    } else if (line.startsWith('\\exp')) {
      const args = extractCommandArgs(line, '\\exp');
      if (args && args.length >= 3) {
        currentBlock = {
          type: 'entry',
          title: args[0],
          right: args[1],
          subtitle: args[2],
          bullets: [],
        };
        currentSection.items.push(currentBlock);
      }
    } else if (line.startsWith('\\item')) {
      const text = line.replace(/^\\item\s*/, '');
      if (currentBlock) {
        currentBlock.bullets.push(text);
      } else {
        currentSection.items.push({ type: 'bullet', text });
      }
    } else if (line.startsWith('\\cert')) {
      const args = extractCommandArgs(line, '\\cert');
      if (args && args[0]) {
        currentSection.items.push({ type: 'bullet', text: args[0] });
      }
    }
  }

  return doc;
}
