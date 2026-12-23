/* Bangla labels for navigation and Home (Profile → Language). English is the key, so a missing label simply stays
   English; course codes, times and portal text are never translated. */
export type Lang = "en" | "bn";
const BN: Record<string, string> = {
  Home: "হোম", "Ask EWUdiots": "EWUdiots-কে জিজ্ঞেস করো", Routine: "রুটিন", "Advising Planner": "অ্যাডভাইজিং প্ল্যানার", "Offered Courses": "অফার করা কোর্স", Courses: "কোর্স", Attendance: "উপস্থিতি",
  CGPA: "সিজিপিএ", Analytics: "বিশ্লেষণ", Deadlines: "ডেডলাইন", Fees: "ফি", Scholarships: "স্কলারশিপ", "Google Classroom": "গুগল ক্লাসরুম", "Study Library": "স্টাডি লাইব্রেরি", "Notice Board": "নোটিশ বোর্ড",
  "Campus News": "ক্যাম্পাসের খবর", Alumni: "অ্যালামনাই", "Office hours": "অফিস আওয়ার", "Alumni mentors": "অ্যালামনাই মেন্টর", "Academic calendar": "একাডেমিক ক্যালেন্ডার", Events: "ইভেন্ট", "Jobs & internships": "চাকরি ও ইন্টার্নশিপ",
  Blog: "ব্লগ", "Campus Map": "ক্যাম্পাস ম্যাপ", "Free Rooms": "ফাঁকা রুম", Faculty: "শিক্ষক", Focus: "ফোকাস", "Trophy Room": "ট্রফি রুম", More: "আরও",
  Ledger: "হিসাব", Offered: "অফার কোর্স", Notes: "নোট", Advising: "অ্যাডভাইজিং", Map: "ম্যাপ", "Next class": "পরের ক্লাস", "In class now": "এখন ক্লাস চলছে", Today: "আজ", Tomorrow: "আগামীকাল",
  "Attendance meter": "উপস্থিতির মিটার", Payments: "পেমেন্ট", "Portal sync": "পোর্টাল সিঙ্ক", "Next semester": "পরের সেমিস্টার", "Due soon": "শিগগির জমা", "On campus": "ক্যাম্পাসে",
  Directions: "পথ দেখাও", "Class page": "ক্লাসের পেজ", "Search courses, rooms, teachers": "কোর্স, রুম, শিক্ষক খোঁজো", "See all": "সব দেখো", "Sync all": "সব সিঙ্ক", Grades: "গ্রেড",
  "Good Morning": "শুভ সকাল", "Good Afternoon": "শুভ দুপুর", "Good Evening": "শুভ সন্ধ্যা", "Good Night": "শুভ রাত্রি"
};
/** `en` in the chosen language; unknown labels stay English. */
export const label = (en: string, lang?: string): string => (lang === "bn" && BN[en]) || en;
