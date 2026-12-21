// Weekfit — the sample term that opens on first visit: a fictional university,
// five courses, 22 sections. Nothing here is a real registrar's data.

export const SAMPLE_TERM = { name: 'Spring 2027', startDate: '2027-01-11', weeks: 15 };

export const SAMPLE_COURSES = [
  {
    id: 'cs201', code: 'CS 201', title: 'Data Structures', credits: 4, color: 0,
    sections: [
      { id: 'cs201-l01', code: 'L01', days: [0, 2], start: '09:00', end: '10:15', instructor: 'Prof. A. Reyes', room: 'Science 204' },
      { id: 'cs201-l02', code: 'L02', days: [1, 3], start: '10:30', end: '11:45', instructor: 'Dr. M. Okafor', room: 'Science 204' },
      { id: 'cs201-l03', code: 'L03', days: [0, 2], start: '13:00', end: '14:15', instructor: 'Prof. A. Reyes', room: 'Engineering 112' },
      { id: 'cs201-l04', code: 'L04', days: [1, 3], start: '15:00', end: '16:15', instructor: 'Dr. M. Okafor', room: 'Science 110' },
      { id: 'cs201-l05', code: 'L05', days: [0, 2], start: '15:00', end: '16:15', instructor: 'Prof. L. Tran', room: 'Science 204' },
    ],
  },
  {
    id: 'math211', code: 'MATH 211', title: 'Linear Algebra', credits: 3, color: 1,
    sections: [
      { id: 'math211-l01', code: 'L01', days: [0, 2, 4], start: '10:00', end: '10:50', instructor: 'Dr. S. Iversen', room: 'Math 101' },
      { id: 'math211-l02', code: 'L02', days: [1, 3], start: '09:00', end: '10:15', instructor: 'Dr. S. Iversen', room: 'Math 101' },
      { id: 'math211-l03', code: 'L03', days: [0, 2], start: '11:00', end: '12:15', instructor: 'Prof. K. Adeyemi', room: 'Math 102' },
      { id: 'math211-l04', code: 'L04', days: [1, 3], start: '13:00', end: '14:15', instructor: 'Dr. J. Park', room: 'Math 101' },
      { id: 'math211-l05', code: 'L05', days: [0, 2, 4], start: '14:00', end: '14:50', instructor: 'Prof. K. Adeyemi', room: 'Math 102' },
    ],
  },
  {
    id: 'stat200', code: 'STAT 200', title: 'Applied Statistics', credits: 3, color: 2,
    sections: [
      { id: 'stat200-l01', code: 'L01', days: [1, 3], start: '08:00', end: '09:15', instructor: 'Dr. H. Alvarez', room: 'Stats Lab 3' },
      { id: 'stat200-l02', code: 'L02', days: [0, 2], start: '10:30', end: '11:45', instructor: 'Dr. H. Alvarez', room: 'Stats Lab 3' },
      { id: 'stat200-l03', code: 'L03', days: [1, 3], start: '11:00', end: '12:15', instructor: 'Prof. D. Mensah', room: 'Stats Lab 4' },
      { id: 'stat200-l04', code: 'L04', days: [0, 2], start: '13:00', end: '14:15', instructor: 'Prof. D. Mensah', room: 'Stats Lab 4' },
      { id: 'stat200-l05', code: 'L05', days: [1, 3], start: '14:30', end: '15:45', instructor: 'Dr. H. Alvarez', room: 'Stats Lab 3' },
    ],
  },
  {
    id: 'econ101', code: 'ECON 101', title: 'Principles of Microeconomics', credits: 3, color: 3,
    sections: [
      { id: 'econ101-l01', code: 'L01', days: [0, 2, 4], start: '09:00', end: '09:50', instructor: 'Prof. R. Castillo', room: 'Business 120' },
      { id: 'econ101-l02', code: 'L02', days: [1, 3], start: '10:00', end: '11:15', instructor: 'Dr. N. Haddad', room: 'Business 121' },
      { id: 'econ101-l03', code: 'L03', days: [0, 2], start: '14:30', end: '15:45', instructor: 'Dr. N. Haddad', room: 'Business 120' },
      { id: 'econ101-l04', code: 'L04', days: [1, 3], start: '13:00', end: '14:15', instructor: 'Prof. R. Castillo', room: 'Business 122' },
    ],
  },
  {
    id: 'phil130', code: 'PHIL 130', title: 'Ethics in the Digital Age', credits: 3, color: 4,
    sections: [
      { id: 'phil130-l01', code: 'L01', days: [0, 2], start: '08:00', end: '09:15', instructor: 'Dr. E. Lindqvist', room: 'Humanities 7' },
      { id: 'phil130-l02', code: 'L02', days: [1, 3], start: '15:30', end: '16:45', instructor: 'Prof. T. Nakamura', room: 'Humanities 7' },
      { id: 'phil130-l03', code: 'L03', days: [0, 2], start: '16:30', end: '17:45', instructor: 'Dr. E. Lindqvist', room: 'Humanities 9' },
    ],
  },
];

export const SAMPLE_WEIGHTS = { days: 4, gaps: 3, later: 3, earlyEnd: 3, backups: 2 };
