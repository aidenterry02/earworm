import { Fragment, type ReactNode } from 'react';

/** **bold**, *italic* and `code` inside a line. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g).map((part, i) => {
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>;
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return <code key={i} className="rounded bg-raised px-1 py-0.5 font-mono text-xs">{part.slice(1, -1)}</code>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Renders markdown-lite: paragraphs, "- " lists, "# " headings, bold, italic and code. */
export function Notes({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let paragraph: string[] = [];

  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="list-disc space-y-1.5 pl-4 marker:text-amber">
          {list.map((item, i) => <li key={i}>{inline(item)}</li>)}
        </ul>,
      );
    }
    if (paragraph.length) {
      blocks.push(
        <p key={blocks.length}>
          {paragraph.map((line, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {inline(line)}
            </Fragment>
          ))}
        </p>,
      );
    }
    list = [];
    paragraph = [];
  };

  for (const line of text.split('\n')) {
    const item = /^\s*[-*]\s+(.*)/.exec(line);
    const heading = /^#{1,3}\s+(.*)/.exec(line);
    if (item) {
      if (paragraph.length) flush();
      list.push(item[1]);
    } else if (heading) {
      flush();
      blocks.push(<h4 key={blocks.length} className="font-semibold text-ink">{inline(heading[1])}</h4>);
    } else if (!line.trim()) flush();
    else {
      if (list.length) flush();
      paragraph.push(line);
    }
  }
  flush();
  return <div className="space-y-3 leading-relaxed text-zinc-300">{blocks}</div>;
}
