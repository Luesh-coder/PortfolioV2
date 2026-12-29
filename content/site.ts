// Everything the site says lives here. Edit this file to change copy, projects or links.

export type Project = {
  index: string;
  status: string;
  name: string;
  description: string;
  tags: string[];
  code?: string; // repo link
  demo?: string; // video or live link
};

export type StackGroup = { role: string; items: string[] };

export type CareerEntry = { when: string; role: string; title: string; body: string };

export const site = {
  name: 'Lucio Villena',
  navMark: 'L. Villena',
  title: 'Lucio Villena — Portfolio',
  description: 'Machine learning and embedded systems portfolio of Lucio Villena.',
  email: 'luciovillena7@gmail.com',
  links: {
    github: 'https://github.com/Luesh-coder',
    linkedin: 'https://www.linkedin.com/in/lucio-ruben-villena-97b6b6289/',
    resume: '/docs/Resume_Lucio_Ruben_Villena.pdf', // in public/docs
  },

  hero: {
    role: 'A portfolio by',
    closing: { role: 'MS Computer Engineering', name: 'University of Central Florida' },
  },

  about: {
    label: 'About',
    title: 'Who I am',
    paragraphs: [
      "I'm a computer engineering graduate student at UCF, focused on machine learning. My path runs from embedded systems to ML systems work, with time spent on the other side of the model too — evaluating, comparing and red-teaming AI systems as a data annotation contractor.",
      'I like building things that learn, and tools that make what they learn easier to see.',
    ],
    credits: [
      { role: 'Role', name: 'MS Computer Engineering, UCF' },
      { role: 'Focus', name: 'Machine Learning' },
      { role: 'Base', name: 'Orlando, Florida' },
      { role: 'Roots', name: 'California' },
    ],
  },

  projects: {
    label: 'My work',
    title: 'Projects',
    items: [
      {
        index: '01', status: 'Nov 2026 – present', name: 'Chesscoach',
        description: "An AI coach you play chess against. It rates every move live and answers questions in plain language. Stockfish does the chess, Claude does the talking, and a claim checker verifies each tagged move, win percentage and tactic. Tuning the prompts and checker raised the first-draft pass rate from 38% to 86% on a 21-case evaluation.",
        tags: ['python', 'fastapi', 'react', 'typescript', 'postgresql', 'redis', 'claude api'],
        code: 'https://github.com/Luesh-coder/chesscoach',
      },
      {
        index: '02', status: 'Oct – Dec 2026', name: 'Bone Marrow Cell Classification',
        description: "Classifies microscope images of single bone marrow cells into 21 types. The dataset has about 171,000 images, and its largest class outnumbers its smallest 3,700 to 1. A fine-tuned ResNet-50 reached 0.719 macro-F1 and 87.1% accuracy on the held-out test set. I replaced PyTorch's data loader with my own, cutting memory per worker by about 85%.",
        tags: ['python', 'pytorch', 'resnet-50', 'optuna'],
        code: 'https://github.com/Luesh-coder/Bone-Marrow-Cell-Classification',
      },
      {
        index: '03', status: 'Aug 2025 – May 2026 · 1st place, UCF CREOL Senior Design Showcase', name: 'S.T.A.R.',
        description: 'Spotlight Tracking Automated Recognition: a stage spotlight that follows a performer on its own. I was the only computer engineer on a team of four. YOLO and an OpenCV tracker run on a Raspberry Pi at 15–30 FPS and steer a two-axis gimbal through ESP32-S3 firmware I wrote in C/C++, with a React Native app for manual control. Latency averaged 396 ms against a 500 ms target.',
        tags: ['python', 'c/c++', 'opencv', 'esp32-s3', 'react native'],
        code: 'https://github.com/Luesh-coder/S.T.A.R.-Software',
        demo: 'https://youtu.be/4TAkUadxbjE',
      },
      {
        index: '04', status: 'Fall 2026', name: 'Battery Cycle-Life Prediction',
        description: "Predicts how many cycles a lithium-ion cell will last from its first 100, with a 95% interval on every prediction. I compared six kinds of model on the 124-cell Severson et al. dataset. Gradient boosting averaged 9.9% and 11.6% error on two held-out test sets, and the best deep ensemble's intervals covered 96–98% of held-out cells.",
        tags: ['python', 'pytorch', 'scikit-learn', 'uncertainty'],
        code: 'https://github.com/Luesh-coder/Lithium-Battery-ML-Project',
      },
      {
        index: '05', status: 'in progress', name: 'Champions League Predictor',
        description: "Predicts UEFA Champions League results from about 122,000 matches since 1992, most of them from the clubs' domestic leagues. It averages two XGBoost models with a Dixon-Coles goal model, and picked the right result (win, draw or loss) in 60% of 189 held-out main-stage matches.",
        tags: ['python', 'xgboost', 'sports data'],
        code: 'https://github.com/Luesh-coder/UCLPrediction',
      },
      {
        index: '06', status: 'Mar – May 2026', name: 'Recipe Generation with QLoRA',
        description: "Fine-tunes Google's Gemma 2B to write recipes from a list of ingredients. On a team of four, I built the evaluation side: the data split, the baselines, the ROUGE scoring and the first ablation harness. The best model scored 0.320 ROUGE-L, against 0.214 for Gemma without fine-tuning.",
        tags: ['pytorch', 'hugging face', 'qlora', 'slurm'],
        code: 'https://github.com/TakiTyler/DeepLearningProject',
      },
      {
        index: '07', status: 'Spring 2025', name: 'TravelingGenie',
        description: "A trip planner that turns a group's preferences into day-by-day itineraries with Gemini, built by a team of seven. I wrote REST endpoints for user profiles and itineraries, and moved the API's data layer to Mongoose models.",
        tags: ['node.js', 'express', 'mongodb', 'react'],
        code: 'https://github.com/jermachong/COP4331_LP',
      },
    ] as Project[],
  },

  stack: {
    label: 'My skills',
    title: 'Stack',
    groups: [
      { role: 'Languages', items: ['Python', 'TypeScript · JavaScript', 'C / C++', 'Java', 'SQL'] },
      { role: 'AI & machine learning', items: ['PyTorch · scikit-learn', 'Computer vision · OpenCV', 'LLM tool use · evaluation', 'Uncertainty estimation', 'Red-teaming', 'Pandas'] },
      { role: 'Web & app', items: ['React · Next.js', 'React Native · Expo', 'Tailwind CSS', 'Figma'] },
      { role: 'Back end', items: ['FastAPI', 'Node.js · Express', 'Django REST Framework', 'PostgreSQL · MongoDB', 'Redis'] },
      { role: 'Embedded', items: ['ESP32-S3', 'Raspberry Pi', 'Firmware', 'UART'] },
      { role: 'Tools & testing', items: ['Linux · WSL2', 'Git · Docker · AWS', 'pytest · Playwright', 'Bun', 'Claude Code'] },
    ] as StackGroup[],
  },

  careerPath: {
    label: 'Career path',
    title: 'Education & experience',
    entries: [
      {
        when: '2026 — present', role: 'University of Central Florida', title: 'MS Computer Engineering',
        body: 'Expected May 2028. Coursework: Machine Learning (CAP 5610), Advanced Artificial Intelligence (CAP 5636) and Machine Learning & Pattern Recognition (EEL 5825).',
      },
      {
        when: '2022 — 2026', role: 'University of Central Florida', title: 'BS Computer Engineering',
        body: "GPA 3.62, Dean's and President's List. Coursework: Data Structures & Algorithms (COP 3502 & COP 3503), Embedded Systems (EEL 4745), Operating Systems (COP 4600), Processes for Object-Oriented Development (COP 4331), Computer Architecture (EEL 4768) and Algorithms for Machine Learning (CAP 4611).",
      },
      {
        when: 'earlier', role: 'Hardware & Systems', title: 'Embedded & ML Systems',
        body: 'Hands-on work across embedded systems and machine learning systems.',
      },
    ] as CareerEntry[],
  },

  contact: {
    label: 'Email me',
    title: 'Send me a message',
    intro: 'Write to me directly — about a role, a research idea, or a match prediction you think my model gets wrong. It goes to my personal inbox, and I read everything.',
  },

  footer: { role: 'Designed & built by', year: '2026' },
};
