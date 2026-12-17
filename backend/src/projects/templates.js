// Project templates — each seeds the outline (chapters) with short per-section guidance.

export const TEMPLATES = {
  nigerian_5_chapter: {
    key: 'nigerian_5_chapter',
    label: 'Nigerian 5-Chapter Project',
    description: 'The standard HND/BSc format used across most Nigerian institutions.',
    chapters: [
      { title: 'Chapter One: Introduction', guidance: 'Background of the study, statement of the problem, aim and objectives, research questions, significance, scope and limitations, definition of terms.' },
      { title: 'Chapter Two: Literature Review', guidance: 'Conceptual review, theoretical framework, review of related empirical studies, and the gap your study fills.' },
      { title: 'Chapter Three: Methodology', guidance: 'Research design, population and sample, sampling technique, instruments, validity/reliability, method of data analysis.' },
      { title: 'Chapter Four: Data Presentation and Analysis', guidance: 'Present the data (tables/charts), analyze it against each research question/hypothesis, discuss findings.' },
      { title: 'Chapter Five: Summary, Conclusion and Recommendations', guidance: 'Summary of findings, conclusion, recommendations, suggestions for further study.' }
    ]
  },
  imrad: {
    key: 'imrad',
    label: 'IMRaD',
    description: 'Introduction, Methods, Results, and Discussion — common in journal-style research.',
    chapters: [
      { title: 'Introduction', guidance: 'Motivation, research problem, objectives, and research questions.' },
      { title: 'Methods', guidance: 'Design, participants/materials, procedure, analysis plan.' },
      { title: 'Results', guidance: 'Present findings without interpretation.' },
      { title: 'Discussion', guidance: 'Interpret results, compare to prior work, limitations, implications.' }
    ]
  },
  software_engineering: {
    key: 'software_engineering',
    label: 'Software / Engineering Project',
    description: 'For final-year builds: a system, app, or engineering artifact.',
    chapters: [
      { title: 'Chapter One: Introduction', guidance: 'Problem statement, aim and objectives, scope, significance.' },
      { title: 'Chapter Two: Literature Review', guidance: 'Review of existing systems/approaches and the technology stack considered.' },
      { title: 'Chapter Three: System Analysis and Design', guidance: 'Requirements (functional/non-functional), system architecture, UML diagrams, database design.' },
      { title: 'Chapter Four: Implementation and Testing', guidance: 'Tools used, implementation details, test plan and results.' },
      { title: 'Chapter Five: Summary, Conclusion and Recommendations', guidance: 'Summary, conclusion, limitations, recommendations for future work.' }
    ]
  },
  dissertation: {
    key: 'dissertation',
    label: 'Dissertation (MSc/PhD)',
    description: 'A longer-form structure for postgraduate dissertations.',
    chapters: [
      { title: 'Introduction', guidance: 'Background, problem statement, objectives, research questions/hypotheses, significance.' },
      { title: 'Literature Review', guidance: 'Theoretical framework, empirical review, conceptual framework, research gap.' },
      { title: 'Methodology', guidance: 'Philosophy, design, population and sampling, instruments, data analysis technique, ethical considerations.' },
      { title: 'Results', guidance: 'Findings presented clearly, aligned to each research question/hypothesis.' },
      { title: 'Discussion', guidance: 'Interpretation, comparison with literature, implications.' },
      { title: 'Conclusion and Recommendations', guidance: 'Summary, contributions to knowledge, limitations, recommendations.' }
    ]
  },
  blank: {
    key: 'blank',
    label: 'Blank project',
    description: 'Start from nothing and build your own outline.',
    chapters: [{ title: 'Chapter One', guidance: '' }]
  }
};

export function getTemplate(key) {
  return TEMPLATES[key] || TEMPLATES.blank;
}

export function listTemplates() {
  return Object.values(TEMPLATES).map(({ key, label, description, chapters }) => ({
    key,
    label,
    description,
    chapterCount: chapters.length
  }));
}
