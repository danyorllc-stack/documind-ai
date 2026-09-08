import { Citation, type CitationPill } from "./Citation";

/** Renders assistant text, replacing [Page N · file.pdf] tokens with glowing pills. */
export function MessageContent({
  text,
  citations,
}: {
  text: string;
  citations: CitationPill[];
}) {
  // Match [Page 4 · Contract.pdf] with either · or middot / hyphen
  const re = /\[Page\s+(\d+)\s*[·\-·]\s*([^\]]+?)\]/g;
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(<span key={key++}>{text.slice(last, m.index)}</span>);
    const page = parseInt(m[1], 10);
    const file = m[2].trim();
    const cite =
      citations.find((c) => c.page === page && c.file_name === file) ??
      ({ page, file_name: file } as CitationPill);
    nodes.push(<Citation key={key++} c={cite} />);
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(<span key={key++}>{text.slice(last)}</span>);

  return <div className="whitespace-pre-wrap text-sm leading-relaxed">{nodes}</div>;
}
