export const CODING_QUESTIONS_BY_ROLE = {
  'software-developer': [
    {
      id: 'q1',
      title: '1. Longest Substring Without Repeating Characters',
      difficulty: 'Medium',
      statement:
        'Given a string s, find the length of the longest substring without repeating characters.',
      examples: [
        { input: 's = "abcabcbb"', output: '3', explanation: 'The answer is "abc", with the length of 3.' },
        { input: 's = "bbbbb"', output: '1', explanation: 'The answer is "b", with the length of 1.' },
      ],
      constraints: ['0 <= s.length <= 5 * 10^4', 's consists of English letters, digits, symbols and spaces.'],
      fn: 'lengthOfLongestSubstring', args: 's',
      inputs: [["abcabcbb"],["bbbbb"],["pwwkew"],[""]],
      expected: [3,1,3,0],
    },
    {
      id: 'q2',
      title: '2. Two Sum',
      difficulty: 'Easy',
      statement:
        'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target. You may assume that each input has exactly one solution.',
      examples: [
        { input: 'nums = [2, 7, 11, 15], target = 9', output: '[0, 1]', explanation: 'nums[0] + nums[1] == 9.' },
        { input: 'nums = [3, 2, 4], target = 6', output: '[1, 2]', explanation: 'nums[1] + nums[2] == 6.' },
      ],
      constraints: ['2 <= nums.length <= 10^4', '-10^9 <= nums[i] <= 10^9'],
      fn: 'twoSum', args: 'nums, target',
      inputs: [[[2,7,11,15],9],[[3,2,4],6],[[3,3],6]],
      expected: [[0,1],[1,2],[0,1]],
    },
    {
      id: 'q3',
      title: '3. Merge Intervals',
      difficulty: 'Medium',
      statement:
        'Given an array of intervals where intervals[i] = [start_i, end_i], merge all overlapping intervals and return an array of the non-overlapping intervals.',
      examples: [
        { input: 'intervals = [[1,3],[2,6],[8,10],[15,18]]', output: '[[1,6],[8,10],[15,18]]', explanation: 'Intervals [1,3] and [2,6] overlap and merge into [1,6].' },
      ],
      constraints: ['1 <= intervals.length <= 10^4', 'intervals[i].length == 2'],
      fn: 'merge', args: 'intervals',
      inputs: [[[[1,3],[2,6],[8,10],[15,18]]],[[[1,4],[4,5]]],[[[1,4],[0,4]]]],
      expected: [[[1,6],[8,10],[15,18]],[[1,5]],[[0,4]]],
    },
  ],
};

export const INTERVIEW_QUESTIONS_BY_ROLE = {
  'software-developer': [
    {
      id: 'iq1',
      type: 'Technical',
      question: 'Walk me through a project you built. What was the hardest technical bottleneck and how did you measure the fix?',
      hint: 'Mention architecture, specific bottleneck (e.g., query latency or state re-renders), and the before/after metric.',
    },
    {
      id: 'iq2',
      type: 'Technical',
      question: 'Explain the difference between a HashMap and a Balanced BST. When would you choose one over the other?',
      hint: 'Compare O(1) average lookup vs O(log n) ordered traversal and range queries.',
    },
    {
      id: 'iq3',
      type: 'Technical',
      question: 'What happens when you type a URL in the browser and hit Enter? Cover DNS, TCP/TLS, and HTTP.',
      hint: 'Keep it structured in 4-5 clear steps from DNS lookup to DOM rendering.',
    },
    {
      id: 'iq4',
      type: 'HR',
      question: 'Tell me about a time you received critical feedback on your code or project. How did you respond?',
      hint: 'Use the STAR format: Situation, Task, Action, Result.',
    },
    {
      id: 'iq5',
      type: 'HR',
      question: 'Why do you want to start your career as a Software Developer in a fast-paced product team?',
      hint: 'Connect your projects and ownership mindset to shipping real user features.',
    },
  ],
};

export const PRACTICE_TRACKS = [
  {
    id: 'coding',
    title: 'Coding & Technical Interview',
    subtitle: 'DSA patterns, sliding window, intervals, plus structured follow-up round',
    questionCount: '3 coding + 5 interview prompts',
  },
  {
    id: 'aptitude',
    title: 'Quantitative Aptitude',
    subtitle: 'Quantitative reasoning, probability, time & work, logical series',
    questionCount: '5 timed MCQs',
  },
  {
    id: 'cs',
    title: 'CS Fundamentals',
    subtitle: 'Operating Systems, DBMS & SQL indexing, Computer Networks, OOP',
    questionCount: '5 timed MCQs',
  },
];

export const APTITUDE_QUESTIONS = [
  {
    id: 'apt-1',
    topic: 'Time & Work',
    question: 'A and B can complete a backend module in 12 days and 18 days respectively. If they work together for 4 days, what fraction of the module remains?',
    options: ['4/9', '5/9', '1/3', '2/5'],
    correctIndex: 0,
    explanation: 'Combined 1-day work = 1/12 + 1/18 = 5/36. In 4 days they finish 20/36 = 5/9, so 4/9 remains.',
  },
  {
    id: 'apt-2',
    topic: 'Probability',
    question: 'Two fair dice are thrown simultaneously. What is the probability that the sum of the numbers is a prime number?',
    options: ['5/12', '7/12', '1/2', '13/36'],
    correctIndex: 0,
    explanation: 'Prime sums (2,3,5,7,11) occur in 1 + 2 + 4 + 6 + 2 = 15 out of 36 outcomes = 15/36 = 5/12.',
  },
  {
    id: 'apt-3',
    topic: 'Percentages & Profit',
    question: 'A SaaS subscription price is increased by 25% and later discounted by 20%. What is the net percentage change?',
    options: ['0% change', '5% increase', '5% decrease', '2% decrease'],
    correctIndex: 0,
    explanation: '100 * 1.25 = 125; 125 * 0.80 = 100. Net change is 0%.',
  },
  {
    id: 'apt-4',
    topic: 'Speed & Distance',
    question: 'A train 180 meters long passes a pole in 9 seconds. What is its speed in km/hr?',
    options: ['64 km/hr', '72 km/hr', '80 km/hr', '54 km/hr'],
    correctIndex: 1,
    explanation: 'Speed = 180 / 9 = 20 m/s. In km/hr: 20 * (18/5) = 72 km/hr.',
  },
  {
    id: 'apt-5',
    topic: 'Logical Series',
    question: 'Find the next number in the series: 3, 8, 18, 38, 78, ?',
    options: ['148', '156', '158', '160'],
    correctIndex: 2,
    explanation: 'Each term is (previous * 2) + 2: 78 * 2 + 2 = 158.',
  },
];

export const CS_FUNDAMENTAL_QUESTIONS = [
  {
    id: 'cs-1',
    topic: 'DBMS & Indexing',
    question: 'Which data structure is most commonly used by PostgreSQL and MySQL (InnoDB) for default B-Tree indexes?',
    options: ['Hash Table', 'B+ Tree', 'Red-Black Tree', 'Trie'],
    correctIndex: 1,
    explanation: 'B+ Trees store all values in leaf nodes linked sequentially, making both exact lookups and range queries fast.',
  },
  {
    id: 'cs-2',
    topic: 'Operating Systems',
    question: 'Which of the following is NOT one of the four Coffman conditions required for a deadlock to occur?',
    options: ['Mutual Exclusion', 'Hold and Wait', 'Preemption', 'Circular Wait'],
    correctIndex: 2,
    explanation: 'Deadlock requires No Preemption (resources cannot be forcibly taken away), not Preemption.',
  },
  {
    id: 'cs-3',
    topic: 'Computer Networks',
    question: 'Which HTTP status code indicates that a request succeeded and a new resource was created on the server?',
    options: ['200 OK', '201 Created', '204 No Content', '304 Not Modified'],
    correctIndex: 1,
    explanation: '201 Created is returned when a POST or PUT request creates a new resource.',
  },
  {
    id: 'cs-4',
    topic: 'OOP & Design',
    question: 'What is the main difference between method overloading and method overriding?',
    options: [
      'Overloading is runtime polymorphism; overriding is compile-time',
      'Overloading uses same name with different parameters; overriding redefines a parent method in a subclass',
      'Overriding can only be done with static methods',
      'There is no difference in Java or C++',
    ],
    correctIndex: 1,
    explanation: 'Overloading is compile-time (different signatures in same scope); overriding is runtime (subclass redefines parent method).',
  },
  {
    id: 'cs-5',
    topic: 'Data Structures',
    question: 'What is the worst-case time complexity of searching for an element in a balanced Binary Search Tree (such as an AVL tree)?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
    explanation: 'A balanced BST maintains height O(log n), so search takes O(log n) even in the worst case.',
  },
];

export function exerciseSet(track) {
  const coding = CODING_QUESTIONS_BY_ROLE['software-developer'];
  switch (track) {
    case 'cs': return CS_FUNDAMENTAL_QUESTIONS;
    case 'aptitude': return APTITUDE_QUESTIONS;
    case 'coding': return [...coding,...INTERVIEW_QUESTIONS_BY_ROLE['software-developer']];
    case 'company': return [...coding.slice(0,2),...APTITUDE_QUESTIONS,...CS_FUNDAMENTAL_QUESTIONS];
    default: return [];
  }
}
export function passes(q, output, index) {
  if (q.id==='q2' && Array.isArray(output)) output=[...output].sort((a,b)=>a-b);
  return JSON.stringify(output)===JSON.stringify(q.expected[index]);
}
