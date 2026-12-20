// The instruction for the study page. The model writes the page from the student's own files;
// its content never reaches the server. Why it looks like this: docs/product.md, section 8.

export interface StudyPageInput {
  title: string;
  /** One line per topic: its name and where it is in the student's material. */
  topics: string[];
  /** Long scopes are taught in parts: a few topics on the page, questions on them, then the next part. */
  part: number;
  parts: number;
  language: string;
  sessionId: string;
  stepId: string;
}

export function studyPageInstruction(p: StudyPageInput): string {
  const first = p.part === 1;
  const last = p.part === p.parts;
  const out: string[] = [];
  out.push(
    first
      ? `Make a study page for the student as an HTML artifact (a page they can open and keep). If you cannot make artifacts, write it in the chat with the same sections. Title: "${p.title}".`
      : `Add the next part to the study page you made in this session ("${p.title}"): keep what is there and put the new topics after it. If you cannot find that page, make a new one with the same title.`,
  );
  if (p.parts > 1) out.push(`This is part ${p.part} of ${p.parts}. Write only the topics of this part; the others come after the student has practised these.`);
  out.push(`Topics of this part: ${p.topics.join('; ')}.`);
  out.push('Read those pages and slides first and teach what is there, in the course\'s own notation. If you cannot open one of them, say which, ask the student to paste or photograph it, and do not pretend you read it.');
  out.push(
    'The page must teach a student who sees this for the first time. It is not a formula sheet: someone who reads it must be able to solve a question alone afterwards. Use plain, spoken sentences and explain every new term where it first appears. Skip proofs.',
  );
  if (first) {
    out.push(
      'Start with "The logic": in a few short paragraphs, what problem these topics solve, the one idea behind them and how they build on each other.',
    );
  }
  out.push(
    'Then give each topic its own section, in this order: ' +
      '(a) The idea: two to four sentences in plain words, with a small real-life example when it helps. ' +
      '(b) How to think: the question to ask yourself, or the steps that solve this kind of problem. ' +
      '(c) Formulas: every symbol explained, and when to use it. Leave this part out, heading included, when the topic has none. ' +
      '(d) Worked example from the student\'s material, step by step: what you work out, the general rule, then the numbers. Draw a simple diagram or table when the topic is about structure; in a diagram, no label may touch a line, overlap another label or be cut off at the edge. ' +
      '(e) Write it like this: one or two sentences the student could write in an exam, with the reason included. ' +
      '(f) Watch out: the one mistake that costs the most points here. ' +
      '(g) Your turn: one short question like the example but with changed numbers or a changed situation. Hide the answer behind a click (a <details> element) and show the reasoning in it.',
  );
  out.push('Work out every answer yourself before you write it on the page.');
  if (last) {
    out.push(
      'End the page with "Which method for which question": a small table over all topics on the page (what the question says, what to do first), then the sources: the pages and slides you used.',
    );
  }
  out.push('No filler: if a sentence does not help the student solve a question, leave it out. The page must be easy to read on a phone.');
  if (p.language !== 'en') out.push(`Write it in language "${p.language}".`);
  out.push(
    `Then tell the student in one or two sentences: read it, try each "Your turn" before opening the answer, ask anything that is unclear, and say "ready" when they want to practise. Answer their questions about the page. When they are ready, call next_step with session_id "${p.sessionId}", step_id "${p.stepId}" and done true.`,
  );
  return out.join(' ');
}
