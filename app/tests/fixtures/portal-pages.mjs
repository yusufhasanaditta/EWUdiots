/* Replicas of the real EWU portal pages (layout from portal screenshots, Oct 2026)
   filled with FAKE data. Used by scripts/ext-e2e.mjs to run the real extension
   against portal-shaped pages. The SENSITIVE values must never leave a page. */

export const STUDENT = { name: "Rafi Ahmed Chowdhury", id: "2026-2-60-999" };
export const SENSITIVE = [
  "1711000999", "House 7, Road 3", "PO 1212", "Banasree", "Charpara", "Narail-7500", "05/03/2005", "AB+",
  "1234567890", "00926205101999", "Abdul Karim", "Secret#123", "Single"
];

// Menu links. Some addresses differ from the app's fallbacks on purpose, so the tests prove pages are found through the menu.
const MENU = [["PRE-ADVISING", "/Home/PreCourseRegistration"], ["ADVISING", "#"], ["MY CLASS SCHEDULE", "/Home/ClassSchedule"], ["ADVISING RULES", "/Home/AdvisingRules"],
  ["GRADE REPORT", "/ReportForms/rptGradeSheetStudent.aspx"], ["SEMESTER DROP", "#"], ["CURRICULUMN", "/Home/StudentCurriculum"], ["INSTALLMENT PAYMENT", "/Home/Installment"],
  ["MY ACCOUNTS LEDGER", "/Home/StudentLedger"], ["OFFERED COURSES", "/Home/OfferedCoursesStudent"], ["DEGREE REVIEW", "/Home/DegreeReview"], ["FACULTY EVALUATION", "#"],
  ["CONVOCATION APPLICATION", "#"], ["UPLOAD DOCUMENT", "#"]];

// Portal shell: sidebar menu, header with "Hi, <name>", breadcrumb.
const shell = (title, crumb, body, script = "") => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:sans-serif;margin:0;display:flex}.side{width:260px;background:#1e3a68}.side a{display:block;color:#fff;padding:10px}
main{flex:1}header{background:#1e3a68;color:#fff;padding:16px;display:flex;justify-content:space-between}td,th{padding:6px 10px;border:1px solid #ddd}
.tab-pane{display:none}.tab-pane.active{display:block}.modal{display:none}</style></head><body>
<nav class="side"><ul class="list-unstyled">${MENU.map(([m, h]) => `<li><a href="${h}">${m}</a></li>`).join("")}</ul></nav>
<main><header><span>EAST WEST UNIVERSITY</span><span><i class="fa fa-bell"></i> 0 <span class="user">Hi, ${STUDENT.name}</span> <a class="dropdown-item" href="/Home/Profile">Profile</a> <a href="/Account/Logout">Logout</a></span></header>
<div class="breadcrumb"><a href="/Home/Index">Home</a> / ${crumb}</div>${body}</main>${script ? `<script>${script}</script>` : ""}</body></html>`;

const table = (head, rows) => `<table class="table"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const semSelect = (id, sems, sel) => `<select id="${id}" class="form-control">${sems.map((s) => `<option${s === sel ? " selected" : ""}>${s}</option>`).join("")}</select>`;
// Data appears only after pressing the Show button, like the portal's AJAX tables.
const later = (btn, target, html) => `document.getElementById(${JSON.stringify(btn)}).addEventListener("click",()=>setTimeout(()=>{document.getElementById(${JSON.stringify(target)}).innerHTML=${JSON.stringify(html)}},300));`;

const SCHEDULE_ROWS = [
  ["1", "CHE109", "6", "4", "MW 1:30PM-3:00PM", "FUB-903", "No", "No", "KTRA", "DR. KARIM T. RAHMAN", "ktr.sample@ewubd.edu"],
  ["2", "CHE109 Lab", "6", "4", "S 1:30PM-3:30PM", "FUB-804 (Chemistry Lab)", "No", "No", "KTRA", "DR. KARIM T. RAHMAN", "ktr.sample@ewubd.edu"],
  ["3", "CSE106", "14", "3", "MW 8:30AM-10:00AM", "AB2-702", "No", "No", "SNR", "Ms. Sadia Nur Rahman", "sadia.nur@ewubd.edu"],
  ["4", "MAT102", "7", "3", "MW 4:50PM-6:20PM", "FUB-203", "No", "No", "AMS", "Mr. Arif M. Sarker", "arif.ms@ewubd.edu"],
  ["5", "ENG7101", "23", "3", "TR 10:10AM-11:40AM", "AB1-201", "No", "No", "MSZ", "Ms. Zara Sultana", "zara.s@ewubd.edu"]
];

export const PAGES = {
  "/Home/Index": shell("EWU Student Portal", "Dashboard", `<div class="alert alert-info">Welcome to East West University Student Portal!</div>`),

  "/Home/Profile": shell("EWU Student Portal", "Profile", `
<div class="row"><div class="col-md-4 card"><img alt="" src="data:,"><h4>${STUDENT.name.toUpperCase()}</h4>
<p>Student ID: ${STUDENT.id}</p><p>Unique ID: 00926205101999</p><p>Program: CSE</p><p>Department: CSE</p><p>Credits completed: 7.5</p><p>CGPA: 3.15</p></div>
<div class="col-md-4"><h5>CONTACT INFORMATION</h5><p><i class="fa fa-phone"></i> 1711000999</p><p><i class="fa fa-envelope"></i> ${STUDENT.id}@std.ewubd.edu</p>
<h5>PRESENT ADDRESS</h5><p>House 7, Road 3, Banasree, Dhaka</p><h5>PERMANENT ADDRES</h5><p>Village Charpara, P.O. Kalia, Narail-7500</p></div>
<div class="col-md-4"><h5>OTHER DETAILS</h5><table class="table">
<tr><th>Admitted Semester:</th><td>Summer-2026</td></tr><tr><th>Date of Admission:</th><td>23/04/2026</td></tr>
<tr><th>Date of Birth:</th><td>05/03/2005</td></tr><tr><th>Blood Group:</th><td>AB+</td></tr><tr><th>Marital Status:</th><td>Single</td></tr>
<tr><th>National ID:</th><td>1234567890</td></tr><tr><th>Advisor:</th><td>Dr. Nasima Akter Hossain(NAH)<br><a href="mailto:nasima.h@ewubd.edu">nasima.h@ewubd.edu</a></td></tr>
<tr><th>Pending Documents:</th><td></td></tr></table></div></div>`),

  "/Home/ClassSchedule": shell("EWU Student Portal", "Class Schedule", `
<div class="row">${semSelect("sem", ["Spring-2027", "Fall-2026", "Summer-2026"], "Fall-2026")}
<button id="show" class="btn">SHOW COURSES</button> <button class="btn"><i class="fa fa-print"></i> PRINT SLIP</button></div><div id="result"></div>`,
  later("show", "result", table(["Serial", "Course", "Section", "Credits", "Timing", "Room No.", "WithDraw Status", "Drop Status", "Faculty Initial", "Faculty Name", "Faculty Email"], SCHEDULE_ROWS))),

  "/Home/AdvisingRules": shell("EWU Student Portal", "Advising Rules", `<div class="panel"><div class="panel-heading">ADVISING RULES</div><div class="panel-body row">
${[["Program Type", "Undergraduate"], ["Department", "Department of CSE"], ["Completed Credit", ""], ["Max Courses per day", "3"], ["Minimum CGPA Required", "2.16"], ["Max CGPA Required", "4"],
  ["Student ID", STUDENT.id], ["Unique ID", "00926205101999"], ["Max Credit", "15"], ["Min Credit", "9"], ["Max Course", "6"], ["Min Course", "3"], ["Max Course Drop", ""], ["Max Course Left at F TAB", "0"]]
  .map(([l, v]) => `<div class="col-md-6"><div class="col-md-5"><label>${l} :</label></div><div class="col-md-7">${v}</div></div>`).join("")}</div></div>`),

  "/ReportForms/rptGradeSheetStudent.aspx": `<!DOCTYPE html><html><head><title>Grade Report</title></head><body>
<div class="toolbar"><input type="text" value="1" size="3"> of 1 <input type="text" title="Find text in report"> Find | Next</div>
<div id="ReportViewer1"><table><tr><td><b>EAST WEST UNIVERSITY</b></td><td>Student's Copy</td></tr>
<tr><td>Plot No. A/2, Jahurul Islam City, Aftabnagar Dhaka 1212</td></tr></table>
<table><tr><td>Grade Report:</td><td>21 Oct, 2026</td><td>Abdul Karim Chowdhury</td></tr><tr><td>EWU ID:</td><td>${STUDENT.id}</td><td>House 7, Road 3</td></tr>
<tr><td>Unique ID:</td><td>00926205101999</td><td>Banasree</td></tr><tr><td>Name:</td><td><b>${STUDENT.name}</b></td><td>PO 1212, Dhaka</td></tr>
<tr><td>Degree Objective:</td><td>B.Sc. in Computer Science and Engineering</td></tr></table>
<table><tr><td>Course</td><td>Title of the Course</td><td>cr</td><td>grd</td><td>gp</td><td>gpacr</td></tr>
<tr><td colspan="6"><b>2026 Summer</b></td></tr>
<tr><td>CSE103</td><td>Structured Programming</td><td>4.5</td><td>B+</td><td>14.62</td><td>4.5</td></tr>
<tr><td>ENG099</td><td>Remedial English</td><td>0.0</td><td>P</td><td>0.00</td><td>0.0</td></tr>
<tr><td>MAT101</td><td>Differential &amp; Integral Calculus</td><td>3.0</td><td>B</td><td>9.00</td><td>3.0</td></tr>
<tr><td>CSE489</td><td>Mobile Application Development</td><td>3.0</td><td>W</td><td>0.00</td><td>0.0</td></tr>
<tr><td colspan="2">CGPA: 3.15</td><td colspan="4">Term GPA: 3.15</td></tr></table>
<table><tr><td>Summary:</td><td>CGPA: 3.15 (out of 4.00)</td><td>gpacr: 7.50</td><td>Credit Earned: 7.50</td><td>Minimum Credits Required: 140.00</td></tr></table>
<table><tr><td>A+ =4.0</td><td>B- =2.75</td><td>S = Satisfactory=0</td></tr><tr><td>A =3.75</td><td>C+ =2.50</td><td>P= Pass=0</td></tr></table></div></body></html>`,

  "/Home/DegreeReview": shell("EWU Student Portal", "Degree Review", `<fieldset><legend>Degree Analysis</legend><h3>B.Sc. in Computer Science and Engineering</h3>
<div class="row"><div class="col-md-6"><fieldset><legend>Student Information</legend>
<div class="form-group"><label class="col-md-4">Student Id</label><input class="form-control" readonly value="${STUDENT.id}"></div>
<div class="form-group"><label class="col-md-4">Student Name</label><input class="form-control" readonly value="${STUDENT.name}"></div>
<div class="form-group"><label>CGPA</label><input class="form-control" readonly value="3.15"><label>Cr Atn</label><input class="form-control" readonly value="7.5"><label>Cr Earn</label><input class="form-control" readonly value="7.5"></div>
<div class="form-group"><label>Min Credit Required</label><input class="form-control" readonly value="140"></div>
<div class="form-group"><label>Remaining Credit</label><input class="form-control" readonly value="132.5"></div></fieldset></div>
<div class="col-md-6"><fieldset><legend>Credits Completion Summary</legend>${table([], [["Basic Science Courses", "0 (Out of 11)"], ["Mathematics and Statistics Courses", "3 (Out of 15)"],
  ["Compulsory Language and General Education Courses", "0 (Out of 9)"], ["Elective General Education Courses", "0 (Out of 9)"], ["Core Computer Science and Engineering Courses", "4.5 (Out of 62)"],
  ["Capstone Project", "0 (Out of 6)"], ["Non-major Elective Computer Science and Engineering Courses", "0 (Out of 8)"], ["Others", "0 (Out of 0)"], ["Major", "0 (Out of 20)"]])}</fieldset></div></div>
<h3>Core Computer Science and Engineering Courses</h3><p>Completed:4.5 Remaining:57.5</p>
${table(["Sl.", "Course", "Title", "Credit", "Grade", "Factor", "Grd Point", "Crd Earn"], [["1", "CSE103", "Structured Programming", "4.5", "B+", "3.25", "14.62", "4.5"], ["", "", "", "", "", "Total", "14.62", "4.5"]])}
<h3>Other Courses</h3>${table(["Sl.", "Course", "Title", "Credit", "Grade", "Factor", "Grd Point", "Crd Earn"], [["1", "ENG099", "Remedial English", "0", "P", "0", "0", "0"]])}</fieldset>`),

  "/ReportForms/AdvisingSlip.aspx": `<!DOCTYPE html><html><head><title>Advising Slip</title></head><body>
<div class="toolbar"><input type="text" value="1" size="3"> of 1</div><div id="ReportViewer1">
<table><tr><td>East West University</td><td>Student Copy</td></tr><tr><td>A/2, Jahurul Islam Avenue, Jahurul Islam City, Aftabnagar, Dhaka-1212</td></tr></table>
<table><tr><td>Wednesday, October 21, 2026 8:45 PM</td><td><u>Advising / Deposit Slip</u></td></tr>
<tr><td>Name:</td><td>${STUDENT.name}</td><td>ID#</td><td>${STUDENT.id}</td><td>Fall-2026</td></tr></table>
${table(["Course(s)", "Sec", "Cr", "Tuition", "Time-WeekDay", "Room", "Remarks"], [["CHE109", "6", "4.00", "26000.00", "MW 1:30PM-3:00PM", "FUB-903", ""], ["CHE109 Lab", "", "", "", "S 1:30PM-3:30PM", "FUB-804 (Chemistry Lab)", ""],
  ["CSE106", "14", "3.00", "19500.00", "MW 8:30AM-10:00AM", "AB2-702", ""], ["ENG7101", "23", "3.00", "16500.00", "TR 10:10AM-11:40AM", "AB1-201", ""], ["MAT102", "7", "3.00", "19500.00", "MW 4:50PM-6:20PM", "FUB-203", ""]])}
<table><tr><td>Tuition Fee</td><td>81500.00</td><td>a) Bank Asia PLC (Any Branch )</td></tr><tr><td>Laboratory Fee</td><td>4000.00</td><td>b) United Commercial Bank PLC (Any Branch)</td></tr>
<tr><td>Student Activity Fee</td><td>1200.00</td></tr><tr><td>Library Fee</td><td>1000.00</td></tr>
<tr><td>Grand Total</td><td>Last Date:</td><td>24/9/2026</td><td>87700.00</td></tr><tr><td>Grand Total with Late Fee</td><td>Last Date:</td><td>29/10/2026</td><td>88200.00</td></tr>
<tr><td>Grand Total with Late Fee</td><td>Last Date:</td><td>5/11/2026</td><td>88700.00</td></tr><tr><td>Grand Total with Late Fee</td><td>Last Date:</td><td>22/11/2026</td><td>90700.00</td></tr></table>
<p>Student's Signature: ........ Authorized Signature (By Bank): ........</p></div></body></html>`,

  "/Home/OfferedCoursesStudent": shell("EWU Student Portal", "Offered Courses", `<div class="row"><label>Department</label>${semSelect("dept", ["Department of CSE", "Department of EEE"], "Department of CSE")}
<label>Semester</label>${semSelect("sem", ["Fall-2026", "Spring-2027"], "Spring-2027")}<button id="show" class="btn"><i class="fa fa-eye"></i> Show Offered Courses</button> <button class="btn">Print</button></div><div id="result"></div>`,
  later("show", "result", table(["Course", "Section", "Timing", "Room No", "Dedicated department", "Capacity"], [
    ["CSE110", "1", "ST 08:30 AM - 10:00 AM", "AB2-702", "", "38 / 40"], ["CSE110", "2", "MW 10:10 AM - 11:40 AM", "AB2-703", "", "40 / 40"],
    ["CSE110", "1", "R 08:30 AM - 10:30 AM", "AB3-501 (Lab)", "", "38 / 40"], ["MAT104", "1", "MW 01:30 PM - 03:00 PM", "FUB-203", "", "20 / 45"],
    ["MAT104", "2", "ST 10:10 AM - 11:40 AM", "FUB-204", "", "11 / 45"], ["PHY109", "1", "TR 11:50 AM - 01:20 PM", "FUB-501", "", "30 / 40"],
    ["ENG7102", "3", "ST 01:30 PM - 03:00 PM", "AB1-201", "", "25 / 40"], ["AIML501", "1", "F 03:00 PM - 06:00 PM", "215 (General Purpose Programming Lab)", "", "19 / 40"]]))),

  "/Home/PreCourseRegistration": shell("EWU Student Portal", "Pre-Advising", `<h3>SPRING-2027</h3>
<ul class="nav nav-tabs"><li><a href="#f">F Grade Courses</a></li><li class="active"><a href="#rec">Recommended Courses</a></li><li><a href="#d">D / D+ Courses</a></li><li><a href="#r">Retakable Courses</a></li></ul>
<div class="tab-pane" id="f">${table(["Course", "Credits", "Prerequisite"], [["XYZ999", "3", ""]])}</div>
<div class="tab-pane active" id="rec">${table(["Course", "Credits", "Prerequisite"], [["ACT101", "3", ""], ["CSE110", "4.5", "CSE103,CSE106"], ["MAT104", "3", "MAT101"], ["PHY109", "4", ""]])}</div>
<div class="selected"><h4>SELECTED COURSES</h4>${table(["Course", "Credits", "Action"], [["CSE110", "4.5", ""], ["MAT104", "3", ""]])}<p>Credits taken 7.5</p></div>
<div class="modal"><p>6. Student cannot take more than 2 classes in same day.</p></div>`),

  "/Home/StudentLedger": shell("EWU Student Portal", "My Accounts Ledger", table(["SL", "Semester", "Date", "Voucher No", "Voucher Type", "Particulars", "Debit", "Credit", "Balance"], [
    ["1", "Summer-2026", "20/05/2026", "INV-10021", "Invoice", "Tuition and fees", "61,200.00", "0.00", "61,200.00"],
    ["2", "Summer-2026", "22/05/2026", "RCV-55102", "Receipt", "Bank deposit", "0.00", "61,200.00", "0.00"],
    ["3", "Fall-2026", "15/09/2026", "INV-10877", "Invoice", "Tuition and fees", "87,700.00", "0.00", "87,700.00"],
    ["4", "Fall-2026", "16/09/2026", "CRN-2201", "Credit Note", "Merit scholarship 25%", "0.00", "20,375.00", "67,325.00"],
    ["5", "Fall-2026", "20/09/2026", "RCV-58800", "Receipt", "Bank deposit", "0.00", "40,000.00", "27,325.00"]])),

  "/Home/Installment": shell("EWU Student Portal", "Installment Payment", `<h4>Fall-2026</h4>${table(["Installment", "Last Date", "Amount", "Status"], [
    ["1st Installment", "24/09/2026", "40,000.00", "Paid"], ["2nd Installment", "29/10/2026", "27,325.00", "Unpaid"]])}`),

  "/Home/StudentCurriculum": shell("EWU Student Portal", "Curriculum", `<h4>B.Sc. in Computer Science and Engineering</h4>${table(["SL", "Course", "Title", "Credit", "Prerequisite"], [
    ["1", "CSE103", "Structured Programming", "4.5", ""], ["2", "CSE106", "Discrete Mathematics", "3", ""], ["3", "CSE110", "Object Oriented Programming", "4.5", "CSE103"],
    ["4", "MAT101", "Differential and Integral Calculus", "3", ""], ["5", "MAT102", "Differential Equations and Coordinate Geometry", "3", "MAT101"],
    ["6", "CSE207", "Data Structures", "4", "CSE110, CSE106"], ["7", "CSE209", "Electrical Circuits", "4", "PHY109"], ["8", "PHY109", "Engineering Physics I", "4", ""]])}`),

  "/": `<!DOCTYPE html><html><head><title>EWU Student Panel: Login</title></head><body><form id="loginform">
<input type="text" placeholder="Student ID" id="username" name="Username"><input type="password" placeholder="Password" id="pass" name="Password">
<button type="button">Sign in</button></form></body></html>`
};

/* The portal's JSON (what its Angular pages load), FAKE data. Extra private-looking fields (mobile, NID) must never
   leave the page: the app's script keeps only academic fields. */
const apiRow = (code, name, sec, slot, room, ini, fac, cr, extra = {}) => ({ CourseCode: code, CourseName: name, SectionName: sec, TimeSlotName: slot, RoomName: room, ShortName: ini,
  FacultyName: fac, CreditHour: cr, DropStatus: "No", WithDrawStatus: "No", StudentName: STUDENT.name, MobileNo: "1711000999", NationalId: "1234567890", ...extra });
export const API = {
  "/api/utility/GetSemesterForDropDown": [
    { SemesterId: 51, SemesterName: "Spring 2027", StartingDate: "2027-01-10T00:00:00", EndingDate: "2027-05-05T00:00:00" },
    { SemesterId: 50, SemesterName: "Fall 2026", StartingDate: "2026-09-08T00:00:00", EndingDate: "2026-12-24T00:00:00" },
    { SemesterId: 49, SemesterName: "Summer 2026", StartingDate: "2026-05-17T00:00:00", EndingDate: "2026-09-02T00:00:00" },
    { SemesterId: 48, SemesterName: "Spring 2026", StartingDate: "2026-01-11T00:00:00", EndingDate: "2026-05-06T00:00:00" },
    { SemesterId: 47, SemesterName: "Fall 2025", StartingDate: "2025-09-07T00:00:00", EndingDate: "2025-12-24T00:00:00" },
    { SemesterId: 46, SemesterName: "Summer 2025", StartingDate: "2025-05-18T00:00:00", EndingDate: "2025-09-10T00:00:00" },
    { SemesterId: 45, SemesterName: "Spring 2025", StartingDate: "2025-01-12T00:00:00", EndingDate: "2025-05-07T00:00:00" }],
  "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/51": [],
  "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/50": [
    apiRow("CHE109", "Engineering Chemistry I", 6, "MW 01:30PM-03:00PM", "FUB-903", "KTRA", "DR. KARIM T. RAHMAN", 4),
    apiRow("CHE109 Lab", "Engineering Chemistry I Lab", 6, "S 01:30PM-03:30PM", "FUB-804 (Chemistry Lab)", "KTRA", "DR. KARIM T. RAHMAN", 0),
    apiRow("CSE106", "Discrete Mathematics", 14, "MW 08:30AM-10:00AM", "AB2-702", "SNR", "Ms. Sadia Nur Rahman", 3),
    apiRow("MAT102", "Differential Equations", 7, "MW 04:50PM-06:20PM", "FUB-203", "AMS", "Mr. Arif M. Sarker", 3),
    apiRow("ENG7101", "Academic Writing", 23, "TR 10:10AM-11:40AM", "AB1-201", "MSZ", "Ms. Zara Sultana", 3),
    apiRow("BUS101", "Introduction to Business", 2, "TR 01:30PM-03:00PM", "AB1-301", "RKH", "Mr. Rafiq K. Hasan", 3, { DropStatus: "Yes" })],
  "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/49": [
    apiRow("CSE103", "Structured Programming", 3, "ST 10:10AM-11:40AM", "AB3-401", "NHR", "Dr. Nadia H. Rahman", 4.5, { Grade: "B+" }),
    apiRow("CSE103 Lab", "Structured Programming Lab", 3, "R 08:30AM-10:30AM", "AB3-502 (Lab)", "NHR", "Dr. Nadia H. Rahman", 0),
    apiRow("MAT101", "Differential and Integral Calculus", 5, "MW 11:50AM-01:20PM", "FUB-201", "FRB", "Ms. Farhana R. Bushra", 3, { Grade: "B" })],
  "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/48": [],
  "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/47": [],
  "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/46": [],
  "/api/Advising/GetSemesterStudentWiseAdvisingCourseListStudent/45": [apiRow("XYZ999", "Must not be read", 1, "ST 08:30AM-10:00AM", "AB1-101", "ZZZ", "Not Read", 3)],
  "/api/Advising/GetAllRoutine": [
    { ...apiRow("CSE110", "Object Oriented Programming", 1, "ST 08:30AM-10:00AM", "AB2-702", "NHR", "Dr. Nadia H. Rahman", 4.5), SeatTaken: 38, SeatCapacity: 40, SemesterName: "Spring 2027" },
    { ...apiRow("CSE110", "Object Oriented Programming", 2, "MW 10:10AM-11:40AM", "AB2-703", "NSA", "Dr. Nusrat S. Alam", 4.5), SeatTaken: 40, SeatCapacity: 40, SemesterName: "Spring 2027" },
    { ...apiRow("MAT104", "Linear Algebra", 1, "MW 01:30PM-03:00PM", "FUB-203", "AMS", "Mr. Arif M. Sarker", 3), SeatTaken: 20, SeatCapacity: 45, SemesterName: "Spring 2027" },
    { ...apiRow("PHY109", "Engineering Physics I", 1, "TR 11:50AM-01:20PM", "FUB-501", "MZH", "Dr. M. Zahid Hossain", 4), SeatTaken: 30, SeatCapacity: 40, SemesterName: "Spring 2027" }]
};

/* Offered Courses (every department), Attendance History and the ledger, as the portal's JSON. FAKE data; the private
   fields (name, father's name, mobile) must be stripped before anything leaves the page. */
const offRow = (code, sec, slot, room, ini, taken, cap) => ({ ...apiRow(code, code, sec, slot, room, ini, "Fake Faculty", 3), SeatTaken: taken, SeatCapacity: cap });
const ok = (Result) => ({ IsSuccess: true, Message: null, Result });
Object.assign(API, {
  "/api/utility/GetAllAcademicDepartments": [{ DepartmentId: 1, DepartmentName: "Department of CSE" }, { DepartmentId: 2, DepartmentName: "Department of Mathematics" }],
  "/api/utility/GetAllOfferedCoursesBySemAndDept?deptid=1&semesterid=51": [offRow("CSE200", 12, "M 01:30 PM - 03:30 PM", "436 (Competitive Programming Lab)", "ABC", 28, 35), offRow("CSE110", 1, "ST 08:30AM-10:00AM", "AB2-702", "NHR", 39, 40)],
  "/api/utility/GetAllOfferedCoursesBySemAndDept?deptid=2&semesterid=51": [offRow("MAT104", 1, "MW 01:30PM-03:00PM", "FUB-203", "AMS", 21, 45)],
  "/api/StudentClassAttendance/GetSemestersForStudent": ok([{ SemesterId: 50, SemesterName: "Fall 2026" }, { SemesterId: 49, SemesterName: "Summer 2026" }]),
  "/api/StudentClassAttendance/GetCoursesForStudentSemester?semesterId=50": ok([{ SectionId: 701, SemesterId: 50, CourseCode: "CHE109", CourseName: "Engineering Chemistry I", SectionName: 6, TotalClasses: 4, PresentCount: 3, AbsentCount: 1, AttendancePercentage: 75, StudentName: STUDENT.name, MobileNo: "1711000999" }]),
  "/api/StudentClassAttendance/GetCoursesForStudentSemester?semesterId=49": ok([{ SectionId: 601, SemesterId: 49, CourseCode: "CSE103", SectionName: 3, TotalClasses: 2, PresentCount: 2, AbsentCount: 0 }]),
  "/api/StudentClassAttendance/GetStudentCourseAttendanceMatrix?sectionId=701&semesterId=50": ok({ Dates: ["2026-09-08T00:00:00", "2026-09-10T00:00:00", "2026-09-15T00:00:00", "2026-09-17T00:00:00"], Cells: [true, true, false, true], TotalClasses: 4, PresentCount: 3, AbsentCount: 1, AttendancePercentage: 75, StudentName: STUDENT.name }),
  "/api/StudentClassAttendance/GetStudentCourseAttendanceMatrix?sectionId=601&semesterId=49": ok({ Dates: ["2026-06-01T00:00:00", "2026-06-03T00:00:00"], Cells: [true, true] }),
  "/api/StudentLedger/GetStudentLedgerByStudentId": [
    { VoucherDate: "2026-09-01T00:00:00", SemesterName: "Fall 2026", VoucherType: "Bill", Particulars: "Tuition fee", Debit: 60000, Credit: 0, StudentName: STUDENT.name, FatherName: "Abdul Karim" },
    { VoucherDate: "2026-09-02T00:00:00", SemesterName: "Fall 2026", VoucherType: "Waiver", Particulars: "Merit scholarship", Debit: 0, Credit: 5000 },
    { VoucherDate: "2026-09-20T00:00:00", SemesterName: "Fall 2026", VoucherType: "Money Receipt", Particulars: "Bank", Debit: 0, Credit: 25000 }],
  "/api/StudentLedger/GetStudentClosingBalance": { Balance: "30000.00", CurrentDue: "30000.00", FirstInstallmentDate: "2026-09-24T00:00:00" }
});
