import React from 'react'

interface MarkdownRendererProps {
  content: string
}

/**
 * Parse inline markdown syntax (**bold**, *italic*, `code`) into safe React nodes without dangerouslySetInnerHTML.
 */
function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-extrabold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic text-slate-700">
          {token.slice(1, -1)}
        </em>
      )
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-slate-200/70 text-emerald-800 font-mono text-[0.85em]"
        >
          {token.slice(1, -1)}
        </code>
      )
    }
    lastIndex = pattern.lastIndex
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }
  return nodes
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  const stripped = trimmed.replace(/^\|/, '').replace(/\|$/, '')
  const cells = stripped.split('|')
  return cells.length >= 2 && cells.every((cell) => /^[\s:-]+$/.test(cell.trim()) && cell.trim().includes('-'))
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return trimmed.split('|').map((cell) => cell.trim())
}

/**
 * Bộ render Markdown thuần React an toàn XSS cho phản hồi của Trợ lý AI.
 * Hỗ trợ: tiêu đề (#..####), in đậm/nghiêng/code, danh sách có/không thứ tự, bảng biểu (GFM tables), trích dẫn và khối code.
 */
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n')
  const elements: React.ReactNode[] = []
  let i = 0
  let keyCounter = 0

  while (i < lines.length) {
    const rawLine = lines[i]
    const trimmed = rawLine.trim()

    // Empty line
    if (!trimmed) {
      i++
      continue
    }

    // Fenced code block ```
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      elements.push(
        <pre
          key={`code-${keyCounter++}`}
          className="my-2 p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      )
      continue
    }

    // Horizontal rule --- or ***
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      elements.push(<hr key={`hr-${keyCounter++}`} className="my-3 border-t border-slate-200" />)
      i++
      continue
    }

    // Headings (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const text = headingMatch[2]
      const headingClasses =
        level === 1
          ? 'text-lg font-black text-slate-900 mt-3 mb-1.5'
          : level === 2
            ? 'text-base font-extrabold text-slate-900 mt-3 mb-1.5'
            : 'text-[0.95rem] font-extrabold text-emerald-800 mt-2.5 mb-1'
      elements.push(
        <div key={`h-${keyCounter++}`} className={headingClasses}>
          {renderInline(text)}
        </div>
      )
      i++
      continue
    }

    // Markdown Table (header row + separator row)
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(lines[i])
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes('|') && !isTableSeparator(lines[i])) {
        rows.push(splitTableRow(lines[i]))
        i++
      }
      elements.push(
        <div key={`tbl-${keyCounter++}`} className="my-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-100/90 border-b border-slate-200">
                {headers.map((header, hIdx) => (
                  <th key={hIdx} className="px-3 py-2 font-extrabold text-slate-800">
                    {renderInline(header)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/70">
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-slate-700 align-top">
                      {renderInline(row[cIdx] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    // Blockquote >
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      elements.push(
        <blockquote
          key={`bq-${keyCounter++}`}
          className="my-2 pl-3.5 py-1.5 border-l-4 border-emerald-400 bg-emerald-50/50 rounded-r-lg text-slate-700 text-sm"
        >
          {quoteLines.map((ql, qIdx) => (
            <p key={qIdx} className="m-0 leading-relaxed">
              {renderInline(ql)}
            </p>
          ))}
        </blockquote>
      )
      continue
    }

    // Unordered list (* or -)
    if (/^[-*+]\s+/.test(trimmed)) {
      const listItems: string[] = []
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*+]\s+/, ''))
        i++
      }
      elements.push(
        <ul key={`ul-${keyCounter++}`} className="my-1.5 pl-5 list-disc space-y-1 text-slate-800">
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      )
      continue
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i++
      }
      elements.push(
        <ol key={`ol-${keyCounter++}`} className="my-1.5 pl-5 list-decimal space-y-1 text-slate-800">
          {listItems.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>
      )
      continue
    }

    // Regular paragraph (group consecutive plain lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s+|```|[-*+]\s+|\d+\.\s+|>|(-{3,}|\*{3,}|_{3,})$)/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim())
      i++
    }
    elements.push(
      <p key={`p-${keyCounter++}`} className="my-1.5 leading-relaxed text-slate-800">
        {paraLines.map((pl, pIdx) => (
          <React.Fragment key={pIdx}>
            {pIdx > 0 && <br />}
            {renderInline(pl)}
          </React.Fragment>
        ))}
      </p>
    )
  }

  return <div className="space-y-1 text-[0.94rem]">{elements}</div>
}

