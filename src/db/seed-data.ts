import { and, gt, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import { feedback, profiles, requests, skills, slots } from './schema.ts';

interface DemoTutorSpec {
  id: string;
  displayName: string;
  bio: string;
  skills: Array<{ subject: string; level: 'beginner' | 'intermediate' | 'advanced' }>;
  futureSlotOffsetsHours: Array<{ startOffsetHours: number; durationMinutes: number }>;
  pastReviews: Array<{ learnerId: string; rating: number; comment: string; daysAgo: number }>;
}

const DEMO_LEARNERS = [
  {
    id: 'demo_learner_aarav',
    displayName: 'Aarav Mehta',
    bio: 'Class 10 student strengthening school mathematics, science concepts, and introductory Python.',
  },
  {
    id: 'demo_learner_diya',
    displayName: 'Diya Banerjee',
    bio: 'Final-year college student practising spoken English, interview skills, and watercolour sketching.',
  },
  {
    id: 'demo_learner_rishi',
    displayName: 'Rishi Pillai',
    bio: 'Working professional learning conversational Hindi, acoustic guitar, and personal finance.',
  },
  {
    id: 'demo_learner_sneha',
    displayName: 'Sneha Deshpande',
    bio: 'Class 12 commerce and humanities student preparing for board exams, economics, and study routines.',
  },
  {
    id: 'demo_learner_mohan',
    displayName: 'Mohan Rao',
    bio: 'Retired engineer exploring gentle yoga, chess strategy, smartphone photography, and everyday digital tools.',
  },
];

export const DEMO_TUTORS: DemoTutorSpec[] = [
  // 1. Tech — Beginner Python Loops (kept with exact ID demo_tutor_ananya)
  {
    id: 'demo_tutor_ananya',
    displayName: 'Ananya Deshmukh',
    bio: 'Patient computer science mentor who teaches school students (Classes 8–12) and adult beginners Python fundamentals, variables, functions, and step-by-step practice with for loops and while loops.',
    skills: [
      { subject: 'Python', level: 'beginner' },
      { subject: 'Python Loops & Control Flow', level: 'beginner' },
      { subject: 'Intro to Programming', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 3, durationMinutes: 60 },
      { startOffsetHours: 26, durationMinutes: 60 },
      { startOffsetHours: 52, durationMinutes: 45 },
      { startOffsetHours: 100, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Ananya traced every step of nested Python for loops patiently until it clicked for my school assignment.',
        daysAgo: 4,
      },
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Zero jargon and very encouraging for complete adult beginners starting Python from scratch.',
        daysAgo: 2,
      },
    ],
  },
  // 2. School Maths
  {
    id: 'demo_tutor_rohan',
    displayName: 'Rohan Kulkarni',
    bio: 'Dedicated school maths tutor helping middle and high school learners (Classes 6–10) master algebra, geometry, fractions, and CBSE/ICSE board exam problem solving without rote memorisation.',
    skills: [
      { subject: 'Mathematics (School & Algebra)', level: 'beginner' },
      { subject: 'Geometry & Trigonometry', level: 'intermediate' },
      { subject: 'Board Exam Maths Prep', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 4, durationMinutes: 60 },
      { startOffsetHours: 28, durationMinutes: 60 },
      { startOffsetHours: 76, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Quadratic equations and trigonometry identities finally make sense after two sessions with Rohan.',
        daysAgo: 6,
      },
    ],
  },
  // 3. Higher Maths
  {
    id: 'demo_tutor_meera',
    displayName: 'Meera Iyer',
    bio: 'Applied mathematics postgraduate supporting Class 11–12 students and college undergraduates with visual intuition for calculus, differential equations, and linear algebra.',
    skills: [
      { subject: 'Calculus', level: 'intermediate' },
      { subject: 'Linear Algebra', level: 'intermediate' },
      { subject: 'Higher Secondary Mathematics', level: 'advanced' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 6, durationMinutes: 60 },
      { startOffsetHours: 30, durationMinutes: 45 },
      { startOffsetHours: 80, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Clear step-by-step walkthrough of integration by parts and eigenvalues.',
        daysAgo: 5,
      },
    ],
  },
  // 4. Spoken English & Communication
  {
    id: 'demo_tutor_kabir',
    displayName: 'Kabir Sharma',
    bio: 'Communications coach guiding college graduates and working adults through natural spoken English fluency, everyday pronunciation, meeting confidence, and presentation clarity.',
    skills: [
      { subject: 'English Speaking & Fluency', level: 'beginner' },
      { subject: 'Workplace Communication', level: 'intermediate' },
      { subject: 'Public Speaking', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 5, durationMinutes: 45 },
      { startOffsetHours: 29, durationMinutes: 60 },
      { startOffsetHours: 74, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Very supportive practice conversations—I feel far more confident speaking in group discussions now.',
        daysAgo: 3,
      },
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Practical tips for clear client presentations without sounding scripted.',
        daysAgo: 8,
      },
    ],
  },
  // 5. English Writing & Grammar
  {
    id: 'demo_tutor_fatima',
    displayName: 'Fatima Siddiqui',
    bio: 'Literature graduate working with school students (Classes 6–12) and adult learners on English grammar, essay structure, reading comprehension, and clear written expression.',
    skills: [
      { subject: 'English Grammar & Writing', level: 'beginner' },
      { subject: 'Essay & Academic Writing', level: 'intermediate' },
      { subject: 'Reading Comprehension', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 7, durationMinutes: 45 },
      { startOffsetHours: 34, durationMinutes: 60 },
      { startOffsetHours: 98, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Helped me structure school essays cleanly and fix recurring grammar mistakes.',
        daysAgo: 7,
      },
    ],
  },
  // 6. Hindi
  {
    id: 'demo_tutor_arjun',
    displayName: 'Arjun Verma',
    bio: 'Bilingual Hindi mentor helping school children, relocating professionals, and lifelong learners build everyday spoken Hindi confidence as well as Devanagari reading and writing.',
    skills: [
      { subject: 'Hindi Speaking & Conversation', level: 'beginner' },
      { subject: 'Hindi Reading & Writing (Devanagari)', level: 'beginner' },
      { subject: 'School Hindi Literature', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 8, durationMinutes: 45 },
      { startOffsetHours: 32, durationMinutes: 45 },
      { startOffsetHours: 78, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Practised practical everyday Hindi phrases for my move to Pune. Very encouraging pace.',
        daysAgo: 4,
      },
    ],
  },
  // 7. Physics & School Science
  {
    id: 'demo_tutor_kavya',
    displayName: 'Kavya Nair',
    bio: 'Physics teacher and science mentor guiding Class 8–12 students through mechanics, electricity, optics, and clear conceptual problem solving using everyday demonstrations.',
    skills: [
      { subject: 'Physics', level: 'intermediate' },
      { subject: 'Science (Classes 8–10)', level: 'beginner' },
      { subject: 'Electricity & Optics', level: 'advanced' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 9, durationMinutes: 60 },
      { startOffsetHours: 50, durationMinutes: 60 },
      { startOffsetHours: 102, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Kavya made Newton laws and ray diagrams easy to picture instead of just memorising formulas.',
        daysAgo: 5,
      },
    ],
  },
  // 8. Chemistry & Biology
  {
    id: 'demo_tutor_siddharth',
    displayName: 'Siddharth Chatterjee',
    bio: 'Biochemistry researcher tutoring high schoolers and college freshers in general chemistry, organic reaction mechanisms, and foundational biology.',
    skills: [
      { subject: 'Chemistry', level: 'beginner' },
      { subject: 'Organic Chemistry', level: 'intermediate' },
      { subject: 'Biology & Life Sciences', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 11, durationMinutes: 60 },
      { startOffsetHours: 54, durationMinutes: 60 },
      { startOffsetHours: 120, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 4,
        comment: 'Great breakdown of chemical equations and mole concept numericals.',
        daysAgo: 9,
      },
    ],
  },
  // 9. Classical Vocal Music
  {
    id: 'demo_tutor_devika',
    displayName: 'Devika Subramanian',
    bio: 'Trained vocalist welcoming children, teens, and adult beginners into classical vocal foundations, shruti alignment, rhythm (taal), and beginner music theory.',
    skills: [
      { subject: 'Indian Classical Vocal Music', level: 'beginner' },
      { subject: 'Music Theory & Rhythm', level: 'beginner' },
      { subject: 'Carnatic Vocal Practice', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 10, durationMinutes: 45 },
      { startOffsetHours: 48, durationMinutes: 45 },
      { startOffsetHours: 96, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Warm, structured voice exercises that fit easily into a busy week.',
        daysAgo: 6,
      },
    ],
  },
  // 10. Guitar
  {
    id: 'demo_tutor_nikhil',
    displayName: 'Nikhil Joshi',
    bio: 'Acoustic guitarist mentoring teens and working adults on fingerstyle basics, smooth chord transitions, strumming rhythm, and playing favourite songs from scratch.',
    skills: [
      { subject: 'Acoustic Guitar', level: 'beginner' },
      { subject: 'Music & Chord Progressions', level: 'intermediate' },
      { subject: 'Songwriting Basics', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 14, durationMinutes: 45 },
      { startOffsetHours: 58, durationMinutes: 60 },
      { startOffsetHours: 108, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Finally mastered clean barre chords and steady strumming after Nikhil adjusted my hand posture.',
        daysAgo: 3,
      },
    ],
  },
  // 11. Painting & Sketching
  {
    id: 'demo_tutor_tanya',
    displayName: 'Tanya Sen',
    bio: 'Illustrator and art educator offering relaxed drawing and painting sessions for creative kids, teenagers, and adults exploring pencil sketching, perspective, and watercolours.',
    skills: [
      { subject: 'Art & Pencil Sketching', level: 'beginner' },
      { subject: 'Watercolour Painting', level: 'beginner' },
      { subject: 'Digital Illustration', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 12, durationMinutes: 60 },
      { startOffsetHours: 36, durationMinutes: 60 },
      { startOffsetHours: 84, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Tanya explained wash layering and shadow values clearly—made weekend painting so enjoyable.',
        daysAgo: 4,
      },
    ],
  },
  // 12. Interview Prep & Career Coaching
  {
    id: 'demo_tutor_vikram',
    displayName: 'Vikramaditya Reddy',
    bio: 'Hiring manager and volunteer career mentor helping final-year college students, career switchers, and mid-career adults refine resumes and practise structured behavioural interviews.',
    skills: [
      { subject: 'Interview Prep & Mock Interviews', level: 'intermediate' },
      { subject: 'Career Coaching & Resume Review', level: 'beginner' },
      { subject: 'Leadership & Case Interviews', level: 'advanced' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 6, durationMinutes: 45 },
      { startOffsetHours: 31, durationMinutes: 60 },
      { startOffsetHours: 79, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'His mock interview feedback helped me tighten my project stories and land two callbacks.',
        daysAgo: 2,
      },
    ],
  },
  // 13. French & Regional Languages
  {
    id: 'demo_tutor_harpreet',
    displayName: 'Harpreet Kaur',
    bio: 'Multilingual volunteer tutor helping school students, travellers, and curious adults build conversational fluency in Punjabi, Tamil basics, and beginner French.',
    skills: [
      { subject: 'French for Beginners', level: 'beginner' },
      { subject: 'Punjabi Conversation', level: 'beginner' },
      { subject: 'Conversational Tamil Basics', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 16, durationMinutes: 45 },
      { startOffsetHours: 62, durationMinutes: 45 },
      { startOffsetHours: 112, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Fun, structured dialogue practice that gets you speaking from the very first session.',
        daysAgo: 7,
      },
    ],
  },
  // 14. Excel & Personal Finance Basics
  {
    id: 'demo_tutor_prashant',
    displayName: 'Prashant Mishra',
    bio: 'Business analyst volunteering practical sessions for young professionals and adults on Excel spreadsheets, data literacy, personal budgeting, and career transition planning.',
    skills: [
      { subject: 'Excel & Spreadsheets', level: 'beginner' },
      { subject: 'Career Transition Planning', level: 'intermediate' },
      { subject: 'Personal Finance Basics', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 18, durationMinutes: 60 },
      { startOffsetHours: 66, durationMinutes: 60 },
      { startOffsetHours: 118, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 4,
        comment: 'Clean pivot table and budget templates I started using at work the very next day.',
        daysAgo: 8,
      },
    ],
  },
  // 15. Web Dev & JS
  {
    id: 'demo_tutor_neha',
    displayName: 'Neha Agarwal',
    bio: 'Frontend engineer coaching college learners and career changers on HTML, CSS, JavaScript fundamentals, React hooks, and building accessible web projects.',
    skills: [
      { subject: 'JavaScript & Web Development', level: 'beginner' },
      { subject: 'React & TypeScript', level: 'intermediate' },
      { subject: 'HTML & CSS', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 7, durationMinutes: 60 },
      { startOffsetHours: 51, durationMinutes: 60 },
      { startOffsetHours: 99, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Untangled React state and responsive layouts in a single focused session.',
        daysAgo: 3,
      },
    ],
  },
  // 16. SQL, DSA & Intermediate Python
  {
    id: 'demo_tutor_karthik',
    displayName: 'Karthik Venkataraman',
    bio: 'Backend software engineer mentoring university students and developers on SQL queries, data structures, technical interview problem solving, and intermediate Python.',
    skills: [
      { subject: 'SQL & Relational Databases', level: 'beginner' },
      { subject: 'Data Structures & Algorithms', level: 'intermediate' },
      { subject: 'Python', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 15, durationMinutes: 60 },
      { startOffsetHours: 60, durationMinutes: 60 },
      { startOffsetHours: 126, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Great at explaining hash maps, SQL joins, and how to think aloud in coding interviews.',
        daysAgo: 5,
      },
    ],
  },
  // 17. Sanskrit
  {
    id: 'demo_tutor_sharada',
    displayName: 'Sharada Gokhale',
    bio: 'Retired school Sanskrit teacher guiding Classes 6–10 students and heritage learners through Sanskrit grammar (sandhi, samasa, vibhakti), shloka pronunciation, and translation.',
    skills: [
      { subject: 'Sanskrit Grammar & Translation', level: 'beginner' },
      { subject: 'School Sanskrit (Classes 6–10)', level: 'intermediate' },
      { subject: 'Shloka Recitation & Pronunciation', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 5, durationMinutes: 45 },
      { startOffsetHours: 38, durationMinutes: 45 },
      { startOffsetHours: 88, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Made Sanskrit verb conjugations and sandhi rules genuinely easy to remember for school exams.',
        daysAgo: 6,
      },
    ],
  },
  // 18. History & Civics
  {
    id: 'demo_tutor_manish',
    displayName: 'Manish Tiwari',
    bio: 'History postgraduate turning timelines into engaging stories for CBSE/ICSE school students (Classes 7–12) and adult history enthusiasts covering ancient, modern Indian, and world history.',
    skills: [
      { subject: 'Indian & World History', level: 'beginner' },
      { subject: 'History & Civics (Classes 8–12)', level: 'intermediate' },
      { subject: 'Answer Writing for Humanities', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 9, durationMinutes: 60 },
      { startOffsetHours: 42, durationMinutes: 60 },
      { startOffsetHours: 94, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Manish connects historical causes and events clearly so I no longer struggle to recall dates.',
        daysAgo: 5,
      },
    ],
  },
  // 19. Economics
  {
    id: 'demo_tutor_shruti',
    displayName: 'Shruti Menon',
    bio: 'Economics lecturer helping Class 11–12 students and college undergraduates understand supply-demand graphs, national income, monetary policy, and Indian economic development.',
    skills: [
      { subject: 'Economics (Micro & Macro)', level: 'beginner' },
      { subject: 'Class 11–12 Board Economics', level: 'intermediate' },
      { subject: 'Indian Economy & Policy', level: 'advanced' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 11, durationMinutes: 60 },
      { startOffsetHours: 46, durationMinutes: 60 },
      { startOffsetHours: 104, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Her real-world Indian examples made elasticity and GDP calculations crystal clear.',
        daysAgo: 3,
      },
    ],
  },
  // 20. Accounts & Commerce
  {
    id: 'demo_tutor_rajeshwari',
    displayName: 'Rajeshwari Bansal',
    bio: 'Chartered accountant mentoring Class 11–12 commerce students, B.Com learners, and small-business owners in bookkeeping, trial balances, partnership accounts, and GST fundamentals.',
    skills: [
      { subject: 'Accountancy & Bookkeeping', level: 'beginner' },
      { subject: 'Commerce & Business Studies', level: 'intermediate' },
      { subject: 'Financial Statements & GST Basics', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 8, durationMinutes: 60 },
      { startOffsetHours: 35, durationMinutes: 60 },
      { startOffsetHours: 86, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Finally understood cash-flow statements and journal adjustments without getting tangled in debits and credits.',
        daysAgo: 4,
      },
    ],
  },
  // 21. UPSC Prep
  {
    id: 'demo_tutor_aditya',
    displayName: 'Aditya Deshpande',
    bio: 'Former civil services interview candidate mentoring college graduates and working aspirants on UPSC Prelims NCERT strategy, GS Mains answer structure, and daily current affairs notes.',
    skills: [
      { subject: 'UPSC Prelims & GS Foundation', level: 'beginner' },
      { subject: 'UPSC Mains Answer Writing', level: 'intermediate' },
      { subject: 'Indian Polity & Current Affairs', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 13, durationMinutes: 60 },
      { startOffsetHours: 55, durationMinutes: 60 },
      { startOffsetHours: 116, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Helped me cut my newspaper reading time in half and build a realistic 6-month UPSC foundation plan.',
        daysAgo: 6,
      },
    ],
  },
  // 22. Competitive Exam Aptitude (SSC, Banking, CAT basics)
  {
    id: 'demo_tutor_pooja',
    displayName: 'Pooja Choudhary',
    bio: 'Bank probationary officer and volunteer coach guiding graduates through quantitative aptitude shortcuts, data interpretation, and logical reasoning for SSC, Banking, and state exams.',
    skills: [
      { subject: 'Competitive Exam Quantitative Aptitude', level: 'beginner' },
      { subject: 'Logical Reasoning & Puzzles', level: 'intermediate' },
      { subject: 'SSC & Banking Exam Prep', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 10, durationMinutes: 60 },
      { startOffsetHours: 44, durationMinutes: 45 },
      { startOffsetHours: 92, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Time-and-work and ratio shortcuts shaved minutes off my mock test timings.',
        daysAgo: 7,
      },
    ],
  },
  // 23. JEE Basics
  {
    id: 'demo_tutor_saurabh',
    displayName: 'Saurabh Saxena',
    bio: 'IIT graduate volunteering foundation sessions for Class 11–12 students building strong fundamentals in JEE Physics mechanics, vectors, coordinate geometry, and multi-concept problem solving.',
    skills: [
      { subject: 'JEE Physics Basics & Mechanics', level: 'intermediate' },
      { subject: 'JEE Maths Foundation', level: 'intermediate' },
      { subject: 'Class 11–12 Problem Solving', level: 'advanced' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 12, durationMinutes: 60 },
      { startOffsetHours: 56, durationMinutes: 60 },
      { startOffsetHours: 110, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Showed how to break down tough projectile and rotational motion problems step by step.',
        daysAgo: 5,
      },
    ],
  },
  // 24. NEET Basics
  {
    id: 'demo_tutor_nivedita',
    displayName: 'Nivedita Rao',
    bio: 'MBBS student helping Class 11–12 medical aspirants master NCERT Biology line by line, human physiology diagrams, genetics numericals, and foundational NEET Chemistry.',
    skills: [
      { subject: 'NEET Biology Basics (NCERT)', level: 'beginner' },
      { subject: 'Human Physiology & Genetics', level: 'intermediate' },
      { subject: 'NEET Chemistry Foundations', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 15, durationMinutes: 60 },
      { startOffsetHours: 61, durationMinutes: 60 },
      { startOffsetHours: 114, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Her NCERT revision checklists and genetics Punnett-square drills made biology feel manageable.',
        daysAgo: 4,
      },
    ],
  },
  // 25. Chess
  {
    id: 'demo_tutor_pranav',
    displayName: 'Pranav Nambiar',
    bio: 'FIDE-rated club player teaching kids (ages 8+), teenagers, and adult beginners core chess openings, tactical forks and pins, endgame checkmates, and calm game review.',
    skills: [
      { subject: 'Chess for Beginners', level: 'beginner' },
      { subject: 'Chess Tactics & Strategy', level: 'intermediate' },
      { subject: 'Endgame & Game Analysis', level: 'advanced' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 4, durationMinutes: 45 },
      { startOffsetHours: 33, durationMinutes: 60 },
      { startOffsetHours: 82, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_mohan',
        rating: 5,
        comment: 'Reviewed three of my online games and immediately spotted why I kept losing pawns in the middlegame.',
        daysAgo: 3,
      },
    ],
  },
  // 26. Yoga
  {
    id: 'demo_tutor_lakshmi',
    displayName: 'Lakshmi Narayan',
    bio: 'Certified Hatha yoga practitioner leading beginner-friendly posture alignment, pranayama breathwork, and gentle mobility routines tailored for students, desk workers, and older adults.',
    skills: [
      { subject: 'Yoga & Hatha Foundations', level: 'beginner' },
      { subject: 'Pranayama & Breathwork', level: 'beginner' },
      { subject: 'Desk Mobility & Senior Yoga', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 2, durationMinutes: 45 },
      { startOffsetHours: 25, durationMinutes: 45 },
      { startOffsetHours: 73, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_mohan',
        rating: 5,
        comment: 'Calm pacing with safe joint modifications—my shoulder stiffness improved in just two weeks.',
        daysAgo: 2,
      },
    ],
  },
  // 27. Tabla
  {
    id: 'demo_tutor_farhan',
    displayName: 'Farhan Qureshi',
    bio: 'Hindustani percussionist introducing children, teens, and adult learners to tabla hand positioning, basic bols (Na, Tin, Ghe, Dha), Teentaal cycles, and steady rhythm practice.',
    skills: [
      { subject: 'Tabla Basics & Bols', level: 'beginner' },
      { subject: 'Hindustani Taal & Rhythm', level: 'intermediate' },
      { subject: 'Tabla Kayda & Accompaniment', level: 'advanced' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 16, durationMinutes: 45 },
      { startOffsetHours: 64, durationMinutes: 45 },
      { startOffsetHours: 122, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Corrected my finger placement on the dayan right away—my sound clarity improved noticeably.',
        daysAgo: 6,
      },
    ],
  },
  // 28. Classical Dance — Bharatanatyam
  {
    id: 'demo_tutor_padmavathi',
    displayName: 'Padmavathi Sundaram',
    bio: 'Senior Bharatanatyam dancer teaching school children, teens, and adult beginners foundational araimandi stance, basic adavus, hasta mudras, and rhythmic footwork.',
    skills: [
      { subject: 'Classical Dance — Bharatanatyam', level: 'beginner' },
      { subject: 'Adavus & Hasta Mudras', level: 'intermediate' },
      { subject: 'Classical Dance Rhythm & Posture', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 11, durationMinutes: 45 },
      { startOffsetHours: 49, durationMinutes: 60 },
      { startOffsetHours: 97, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Welcoming even for adult beginners—broke down Tatta Adavu and mudras without rushing.',
        daysAgo: 5,
      },
    ],
  },
  // 29. Classical Dance — Kathak
  {
    id: 'demo_tutor_nandini',
    displayName: 'Nandini Bhat',
    bio: 'Kathak performer offering lively beginner and intermediate sessions on tatkaar footwork, graceful chakkars (spins), hand movements, and rhythm counting for learners of all ages.',
    skills: [
      { subject: 'Classical Dance — Kathak', level: 'beginner' },
      { subject: 'Kathak Footwork & Spins', level: 'intermediate' },
      { subject: 'Indian Dance Expression (Abhinaya)', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 17, durationMinutes: 45 },
      { startOffsetHours: 67, durationMinutes: 60 },
      { startOffsetHours: 124, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Energetic and encouraging—practising tatkaar with clapping patterns was so much fun.',
        daysAgo: 8,
      },
    ],
  },
  // 30. Painting — Acrylic & Folk Art
  {
    id: 'demo_tutor_rekha',
    displayName: 'Rekha Maurya',
    bio: 'Fine-arts graduate guiding kids, hobbyists, and retirees through acrylic canvas painting, colour mixing, brush control, and traditional Indian Madhubani & Warli folk art.',
    skills: [
      { subject: 'Acrylic Painting for Beginners', level: 'beginner' },
      { subject: 'Madhubani & Indian Folk Art', level: 'beginner' },
      { subject: 'Colour Theory & Composition', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 14, durationMinutes: 60 },
      { startOffsetHours: 53, durationMinutes: 60 },
      { startOffsetHours: 105, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_mohan',
        rating: 5,
        comment: 'Created my very first Madhubani border painting in a single relaxed afternoon session.',
        daysAgo: 7,
      },
    ],
  },
  // 31. Cooking
  {
    id: 'demo_tutor_salma',
    displayName: 'Salma Begum',
    bio: 'Home chef helping hostel students, young adults living away from home, and busy families cook balanced everyday Indian meals, master tadka and spice balance, and plan weekly meal prep.',
    skills: [
      { subject: 'Everyday Indian Cooking', level: 'beginner' },
      { subject: 'Student Meal Prep & Kitchen Basics', level: 'beginner' },
      { subject: 'Regional Curries & Spice Balancing', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 7, durationMinutes: 45 },
      { startOffsetHours: 39, durationMinutes: 60 },
      { startOffsetHours: 90, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Finally nailed fluffy jeera rice and flavourful dal tadka using just one pressure cooker.',
        daysAgo: 3,
      },
    ],
  },
  // 32. Photography
  {
    id: 'demo_tutor_rohit',
    displayName: 'Rohit Malhotra',
    bio: 'Documentary photographer teaching teens, travellers, and retirees smartphone and DSLR camera fundamentals, exposure triangle, natural window light, and clean composition.',
    skills: [
      { subject: 'Photography (Smartphone & DSLR)', level: 'beginner' },
      { subject: 'Composition & Natural Lighting', level: 'intermediate' },
      { subject: 'Basic Photo Editing', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 13, durationMinutes: 45 },
      { startOffsetHours: 57, durationMinutes: 60 },
      { startOffsetHours: 109, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_mohan',
        rating: 5,
        comment: 'Learned how to use exposure lock and rule-of-thirds on my phone camera during morning walks.',
        daysAgo: 4,
      },
    ],
  },
  // 33. Public Speaking & Debate
  {
    id: 'demo_tutor_aishwarya',
    displayName: 'Aishwarya Kulkarni',
    bio: 'Toastmasters speaker and debate coach helping school students (Classes 6–12), college debaters, and shy professionals overcome stage fright, pace speeches, and tell memorable stories.',
    skills: [
      { subject: 'Public Speaking & Stage Confidence', level: 'beginner' },
      { subject: 'Debate & MUN Preparation', level: 'intermediate' },
      { subject: 'Storytelling & Persuasive Talks', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 6, durationMinutes: 45 },
      { startOffsetHours: 37, durationMinutes: 45 },
      { startOffsetHours: 85, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Her breathing and opening-hook tips helped me deliver my school assembly speech without freezing.',
        daysAgo: 5,
      },
    ],
  },
  // 34. Resume Writing
  {
    id: 'demo_tutor_deepak',
    displayName: 'Deepak Srivastava',
    bio: 'Talent acquisition specialist offering hands-on line-by-line resume writing, ATS keyword checks, cover letters, and LinkedIn profile makeovers for college freshers and mid-career switchers.',
    skills: [
      { subject: 'Resume Writing & CV Editing', level: 'beginner' },
      { subject: 'LinkedIn Profile & Portfolio Review', level: 'beginner' },
      { subject: 'Cover Letters & Job Applications', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 8, durationMinutes: 45 },
      { startOffsetHours: 40, durationMinutes: 45 },
      { startOffsetHours: 91, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Turned my generic two-page resume into a crisp one-page CV with quantified internship impact.',
        daysAgo: 2,
      },
    ],
  },
  // 35. Personal Finance
  {
    id: 'demo_tutor_swati',
    displayName: 'Swati Parekh',
    bio: 'Financial educator guiding first-time earners, young families, and retirees on monthly budgeting, emergency funds, index funds & SIP basics, health insurance checks, and Indian income tax filing.',
    skills: [
      { subject: 'Personal Finance & Budgeting', level: 'beginner' },
      { subject: 'SIP, Mutual Funds & Saving Basics', level: 'beginner' },
      { subject: 'Tax Planning & Retirement Basics', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 10, durationMinutes: 45 },
      { startOffsetHours: 47, durationMinutes: 60 },
      { startOffsetHours: 101, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Plain-English explanation of emergency funds and new vs old tax regime with zero sales pitch.',
        daysAgo: 6,
      },
    ],
  },
  // 36. German
  {
    id: 'demo_tutor_kiran',
    displayName: 'Kiran Hegde',
    bio: 'Munich-trained engineer teaching school learners, study-abroad applicants, and working adults German A1–A2 speaking, pronunciation, grammar articles (der/die/das), and Goethe exam basics.',
    skills: [
      { subject: 'German for Beginners (A1–A2)', level: 'beginner' },
      { subject: 'Conversational German', level: 'intermediate' },
      { subject: 'Goethe A1 Exam Basics', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 12, durationMinutes: 45 },
      { startOffsetHours: 59, durationMinutes: 60 },
      { startOffsetHours: 111, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Very clear practice dialogues for German greetings, numbers, and university applications.',
        daysAgo: 5,
      },
    ],
  },
  // 37. French
  {
    id: 'demo_tutor_rhea',
    displayName: "Rhea D'Souza",
    bio: 'Alliance Française certified tutor helping CBSE/ICSE school students and adult travellers build confident French pronunciation, everyday conversation, verb conjugations, and DELF A1–A2 readiness.',
    skills: [
      { subject: 'French Conversation & Pronunciation', level: 'beginner' },
      { subject: 'School French (CBSE / ICSE)', level: 'intermediate' },
      { subject: 'DELF A1–A2 Preparation', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 15, durationMinutes: 45 },
      { startOffsetHours: 63, durationMinutes: 45 },
      { startOffsetHours: 115, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Rhea made French listening and passé composé exercises feel effortless.',
        daysAgo: 7,
      },
    ],
  },
  // 38. Spanish
  {
    id: 'demo_tutor_varun',
    displayName: 'Varun Kapoor',
    bio: 'Language enthusiast and former Madrid exchange student coaching teenagers and adults in beginner-to-intermediate Spanish conversation, travel phrases, and everyday grammar.',
    skills: [
      { subject: 'Spanish for Beginners (A1–A2)', level: 'beginner' },
      { subject: 'Conversational Spanish', level: 'intermediate' },
      { subject: 'Travel & Cultural Spanish', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 18, durationMinutes: 45 },
      { startOffsetHours: 68, durationMinutes: 45 },
      { startOffsetHours: 128, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Fun role-play sessions ordering food and asking directions in Spanish from day one.',
        daysAgo: 4,
      },
    ],
  },
  // 39. Sign Language
  {
    id: 'demo_tutor_anjali',
    displayName: 'Anjali Thomas',
    bio: 'Inclusive education volunteer teaching Indian Sign Language (ISL) alphabet, everyday greetings, family and workplace vocabulary, and respectful deaf-awareness practices for all ages.',
    skills: [
      { subject: 'Sign Language — Indian Sign Language (ISL)', level: 'beginner' },
      { subject: 'Everyday Sign Conversation', level: 'beginner' },
      { subject: 'Inclusive Communication Practice', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 9, durationMinutes: 45 },
      { startOffsetHours: 45, durationMinutes: 45 },
      { startOffsetHours: 95, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Warm, clear visual demonstrations—I learned fingerspelling and 40 everyday ISL signs in two sessions.',
        daysAgo: 3,
      },
    ],
  },
  // 40. Study Skills
  {
    id: 'demo_tutor_gaurav',
    displayName: 'Gaurav Bhardwaj',
    bio: 'Academic mentor working with school teens (Classes 7–12) and college students on active recall, spaced repetition, exam timetables, focused note-taking, and overcoming procrastination.',
    skills: [
      { subject: 'Study Skills & Active Recall', level: 'beginner' },
      { subject: 'Exam Time Management', level: 'beginner' },
      { subject: 'Note-Taking & Memory Techniques', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 5, durationMinutes: 45 },
      { startOffsetHours: 41, durationMinutes: 45 },
      { startOffsetHours: 89, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Built a simple weekly revision schedule that stopped my last-minute exam cramming.',
        daysAgo: 2,
      },
    ],
  },
  // 41. Primary & Middle School Maths
  {
    id: 'demo_tutor_bhavna',
    displayName: 'Bhavna Patel',
    bio: 'Primary and middle-school maths educator helping younger learners (Classes 4–8) build joyful confidence in fractions, decimals, percentages, mental maths, and word problems.',
    skills: [
      { subject: 'School Maths (Classes 4–8)', level: 'beginner' },
      { subject: 'Fractions, Decimals & Percentages', level: 'beginner' },
      { subject: 'Mental Maths & Word Problems', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 6, durationMinutes: 45 },
      { startOffsetHours: 31, durationMinutes: 45 },
      { startOffsetHours: 77, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Super patient with visual pie-chart examples that make fractions click immediately.',
        daysAgo: 9,
      },
    ],
  },
  // 42. Middle School Science & Everyday Experiments
  {
    id: 'demo_tutor_imran',
    displayName: 'Imran Shaikh',
    bio: 'Science communicator helping middle-school learners (Classes 5–9) explore light, magnets, plants, human body systems, and environmental science through simple home experiments.',
    skills: [
      { subject: 'School Science (Classes 5–8)', level: 'beginner' },
      { subject: 'Environmental Science', level: 'beginner' },
      { subject: 'Everyday Science Projects', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 11, durationMinutes: 45 },
      { startOffsetHours: 48, durationMinutes: 45 },
      { startOffsetHours: 103, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_aarav',
        rating: 5,
        comment: 'Made photosynthesis and circuits feel like a fun lab instead of textbook memorisation.',
        daysAgo: 6,
      },
    ],
  },
  // 43. Geography & Social Studies
  {
    id: 'demo_tutor_sunita',
    displayName: 'Sunita Ghosh',
    bio: 'Geography teacher mentoring Classes 6–12 students on Indian physical geography, monsoon climate systems, map pointing skills, and structured board-exam answers.',
    skills: [
      { subject: 'Geography & Map Skills', level: 'beginner' },
      { subject: 'Climate & Earth Science', level: 'intermediate' },
      { subject: 'Social Studies (Classes 6–10)', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 14, durationMinutes: 45 },
      { startOffsetHours: 65, durationMinutes: 60 },
      { startOffsetHours: 117, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Her map-labelling tricks helped me score full marks in my school geography test.',
        daysAgo: 8,
      },
    ],
  },
  // 44. Keyboard & Piano
  {
    id: 'demo_tutor_mayank',
    displayName: 'Mayank Jain',
    bio: 'Pianist and keyboardist teaching kids, teenagers, and working adults two-hand coordination, basic scales, chord inversions, and playing popular Hindi and Western melodies.',
    skills: [
      { subject: 'Keyboard & Piano Basics', level: 'beginner' },
      { subject: 'Music Scales & Chords', level: 'beginner' },
      { subject: 'Reading Sheet Music', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 17, durationMinutes: 45 },
      { startOffsetHours: 69, durationMinutes: 60 },
      { startOffsetHours: 121, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Played my first complete melody with left-hand chords in just three sessions.',
        daysAgo: 4,
      },
    ],
  },
  // 45. Creative Writing & Storytelling
  {
    id: 'demo_tutor_trisha',
    displayName: 'Trisha Das',
    bio: 'Published short-story writer guiding school kids, teens, and adult hobbyists through character building, creative writing prompts, reflective journaling, and poetry.',
    skills: [
      { subject: 'Creative Writing & Short Stories', level: 'beginner' },
      { subject: 'Poetry & Journaling', level: 'beginner' },
      { subject: 'Editing & Story Structure', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 16, durationMinutes: 60 },
      { startOffsetHours: 66, durationMinutes: 60 },
      { startOffsetHours: 119, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Gentle, insightful feedback that helped me finish my very first short story draft.',
        daysAgo: 5,
      },
    ],
  },
  // 46. Tech — Statistics & Data Analysis
  {
    id: 'demo_tutor_vivek',
    displayName: 'Vivek Mahajan',
    bio: 'Data scientist coaching college students and analysts in probability, hypothesis testing, clean charts, and beginner Python Pandas data analysis using practical datasets.',
    skills: [
      { subject: 'Statistics & Probability', level: 'beginner' },
      { subject: 'Data Analysis with Python & Pandas', level: 'intermediate' },
      { subject: 'Data Visualisation Basics', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 19, durationMinutes: 60 },
      { startOffsetHours: 70, durationMinutes: 60 },
      { startOffsetHours: 130, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Explained p-values and Pandas groupby cleanly using a real CSV project.',
        daysAgo: 6,
      },
    ],
  },
  // 47. Tech — UI/UX & Figma Design
  {
    id: 'demo_tutor_pallavi',
    displayName: 'Pallavi Joshi',
    bio: 'Product designer mentoring college students and career switchers on UI/UX principles, wireframing, Figma components, and accessible mobile-first layouts.',
    skills: [
      { subject: 'UI/UX Design Basics', level: 'beginner' },
      { subject: 'Figma Wireframing & Prototyping', level: 'beginner' },
      { subject: 'Design Portfolio Feedback', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 20, durationMinutes: 60 },
      { startOffsetHours: 71, durationMinutes: 45 },
      { startOffsetHours: 132, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_diya',
        rating: 5,
        comment: 'Practical Figma auto-layout tips that immediately cleaned up my college app prototype.',
        daysAgo: 3,
      },
    ],
  },
  // 48. Tech — Digital Literacy for Seniors & Beginners
  {
    id: 'demo_tutor_joseph',
    displayName: 'Joseph Mathew',
    bio: 'Patient technology volunteer helping older adults, parents, and first-time computer users get comfortable with smartphones, UPI & online safety, Google Docs, email, and video calls.',
    skills: [
      { subject: 'Digital Literacy for Seniors', level: 'beginner' },
      { subject: 'Online Safety & Smartphone Basics', level: 'beginner' },
      { subject: 'Everyday Email & Cloud Docs', level: 'beginner' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 3, durationMinutes: 45 },
      { startOffsetHours: 27, durationMinutes: 45 },
      { startOffsetHours: 75, durationMinutes: 45 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_mohan',
        rating: 5,
        comment: 'Zero rush and crystal-clear steps—now I organise family photos and spot scam links confidently.',
        daysAgo: 2,
      },
    ],
  },
  // 49. Languages — Spoken Urdu & Poetry
  {
    id: 'demo_tutor_zoya',
    displayName: 'Zoya Khan',
    bio: 'Urdu language and literature enthusiast teaching teens and adults conversational Urdu pronunciation, everyday vocabulary, beginner Nastaliq reading, and classical poetry appreciation.',
    skills: [
      { subject: 'Spoken Urdu & Pronunciation', level: 'beginner' },
      { subject: 'Urdu Script Basics', level: 'beginner' },
      { subject: 'Hindi-Urdu Poetry Appreciation', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 13, durationMinutes: 45 },
      { startOffsetHours: 52, durationMinutes: 45 },
      { startOffsetHours: 106, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_rishi',
        rating: 5,
        comment: 'Loved learning subtle Urdu pronunciation and everyday expressions in such a warm setting.',
        daysAgo: 7,
      },
    ],
  },
  // 50. Psychology, Focus & Exam Stress Management
  {
    id: 'demo_tutor_tarun',
    displayName: 'Tarun Gogoi',
    bio: 'Psychology postgraduate mentoring Class 11–12 psychology students and learners of all ages on introductory psychology concepts, focus habits, and calm exam-stress strategies.',
    skills: [
      { subject: 'Psychology (Class 11–12 & Intro)', level: 'beginner' },
      { subject: 'Focus Habits & Exam Calm', level: 'beginner' },
      { subject: 'Cognitive Psychology Basics', level: 'intermediate' },
    ],
    futureSlotOffsetsHours: [
      { startOffsetHours: 12, durationMinutes: 45 },
      { startOffsetHours: 43, durationMinutes: 45 },
      { startOffsetHours: 93, durationMinutes: 60 },
    ],
    pastReviews: [
      {
        learnerId: 'demo_learner_sneha',
        rating: 5,
        comment: 'Helped me understand Class 12 psychology chapters and gave practical grounding exercises before tests.',
        daysAgo: 4,
      },
    ],
  },
];

function roundToNextHalfHour(baseMs: number, offsetHours: number): Date {
  const target = new Date(baseMs + offsetHours * 60 * 60 * 1000);
  target.setUTCSeconds(0, 0);
  const mins = target.getUTCMinutes();
  if (mins === 0 || mins === 30) {
    return target;
  }
  if (mins < 30) {
    target.setUTCMinutes(30);
  } else {
    target.setUTCMinutes(0);
    target.setUTCHours(target.getUTCHours() + 1);
  }
  return target;
}

export interface SeedSummary {
  totalDemoTutors: number;
  addedTutors: number;
  addedLearners: number;
  addedSkills: number;
  addedFutureSlots: number;
  addedReviews: number;
}

/**
 * Strictly additive & idempotent demo seed:
 * - Adds only missing demo learners and demo tutors (never duplicates).
 * - Refreshes future slots ONLY for a demo tutor who currently has zero future slots.
 * - Never deletes or modifies any existing demo or non-demo user rows.
 */
export async function seedDemoData(): Promise<SeedSummary> {
  const now = new Date();
  const nowMs = now.getTime();
  const allDemoLearnerIds = DEMO_LEARNERS.map((l) => l.id);
  const allDemoTutorIds = DEMO_TUTORS.map((t) => t.id);
  const allDemoProfileIds = [...allDemoLearnerIds, ...allDemoTutorIds];

  return await db.transaction(async (tx) => {
    const existingProfiles = await tx
      .select({ id: profiles.id })
      .from(profiles)
      .where(inArray(profiles.id, allDemoProfileIds));
    const existingProfileIds = new Set(existingProfiles.map((p) => p.id));

    const existingFutureSlots = await tx
      .select({ tutorId: slots.tutorId })
      .from(slots)
      .where(and(inArray(slots.tutorId, allDemoTutorIds), gt(slots.start, now)));
    const tutorIdsWithFutureSlots = new Set(existingFutureSlots.map((s) => s.tutorId));

    let addedLearners = 0;
    const missingLearners = DEMO_LEARNERS.filter((l) => !existingProfileIds.has(l.id));
    if (missingLearners.length > 0) {
      await tx
        .insert(profiles)
        .values(
          missingLearners.map((learner) => ({
            id: learner.id,
            displayName: learner.displayName,
            bio: learner.bio,
            isDemo: true,
          }))
        )
        .onConflictDoNothing({ target: profiles.id });
      addedLearners = missingLearners.length;
    }

    let addedTutors = 0;
    let addedSkills = 0;
    let addedFutureSlots = 0;
    let addedReviews = 0;

    for (const tutor of DEMO_TUTORS) {
      const isMissingProfile = !existingProfileIds.has(tutor.id);

      if (isMissingProfile) {
        await tx
          .insert(profiles)
          .values({
            id: tutor.id,
            displayName: tutor.displayName,
            bio: tutor.bio,
            isDemo: true,
          })
          .onConflictDoNothing({ target: profiles.id });
        addedTutors++;

        if (tutor.skills.length > 0) {
          await tx.insert(skills).values(
            tutor.skills.map((skill) => ({
              tutorId: tutor.id,
              subject: skill.subject,
              level: skill.level,
              isDemo: true,
            }))
          );
          addedSkills += tutor.skills.length;
        }

        if (tutor.futureSlotOffsetsHours.length > 0) {
          await tx.insert(slots).values(
            tutor.futureSlotOffsetsHours.map((slotSpec) => {
              const start = roundToNextHalfHour(nowMs, slotSpec.startOffsetHours);
              const end = new Date(start.getTime() + slotSpec.durationMinutes * 60 * 1000);
              return {
                tutorId: tutor.id,
                start,
                end,
                isDemo: true,
              };
            })
          );
          addedFutureSlots += tutor.futureSlotOffsetsHours.length;
        }

        for (const review of tutor.pastReviews) {
          const pastStart = new Date(nowMs - review.daysAgo * 24 * 60 * 60 * 1000);
          pastStart.setUTCMinutes(0, 0, 0);
          const pastEnd = new Date(pastStart.getTime() + 60 * 60 * 1000);

          const [pastSlot] = await tx
            .insert(slots)
            .values({
              tutorId: tutor.id,
              start: pastStart,
              end: pastEnd,
              isDemo: true,
            })
            .returning();

          const [completedReq] = await tx
            .insert(requests)
            .values({
              learnerId: review.learnerId,
              slotId: pastSlot.id,
              status: 'completed',
              isDemo: true,
            })
            .returning();

          await tx.insert(feedback).values({
            requestId: completedReq.id,
            rating: review.rating,
            comment: review.comment,
            isDemo: true,
          });
          addedReviews++;
        }
      } else if (!tutorIdsWithFutureSlots.has(tutor.id) && tutor.futureSlotOffsetsHours.length > 0) {
        // Existing demo tutor has no future slots left; add fresh future slots without duplicating profile/skills/reviews
        await tx.insert(slots).values(
          tutor.futureSlotOffsetsHours.map((slotSpec) => {
            const start = roundToNextHalfHour(nowMs, slotSpec.startOffsetHours);
            const end = new Date(start.getTime() + slotSpec.durationMinutes * 60 * 1000);
            return {
              tutorId: tutor.id,
              start,
              end,
              isDemo: true,
            };
          })
        );
        addedFutureSlots += tutor.futureSlotOffsetsHours.length;
      }
    }

    return {
      totalDemoTutors: DEMO_TUTORS.length,
      addedTutors,
      addedLearners,
      addedSkills,
      addedFutureSlots,
      addedReviews,
    };
  });
}

// Single-flight lazy guard so a freshly deployed Cloud Run database (or an existing one
// upgrading from 16 -> 50 demo tutors) automatically adds only missing demo rows once.
let seedCheckInFlight: Promise<void> | null = null;
let verifiedSeeded = false;

export async function ensureDatabaseSeeded(): Promise<void> {
  if (verifiedSeeded) return;
  if (seedCheckInFlight) return await seedCheckInFlight;

  seedCheckInFlight = (async () => {
    const allDemoTutorIds = DEMO_TUTORS.map((t) => t.id);
    const now = new Date();

    const [existingDemoTutors, demoTutorsWithFutureSlots] = await Promise.all([
      db
        .select({ id: profiles.id })
        .from(profiles)
        .where(inArray(profiles.id, allDemoTutorIds)),
      db
        .select({ tutorId: slots.tutorId })
        .from(slots)
        .where(and(inArray(slots.tutorId, allDemoTutorIds), gt(slots.start, now))),
    ]);

    const tutorsWithSlotsSet = new Set(demoTutorsWithFutureSlots.map((s) => s.tutorId));
    const missingAnyTutor = existingDemoTutors.length < DEMO_TUTORS.length;
    const missingAnyFutureSlots = tutorsWithSlotsSet.size < DEMO_TUTORS.length;

    if (missingAnyTutor || missingAnyFutureSlots) {
      await seedDemoData();
    }
    verifiedSeeded = true;
  })().finally(() => {
    seedCheckInFlight = null;
  });

  await seedCheckInFlight;
}
