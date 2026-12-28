async function login(email) {
  const res = await fetch('http://localhost:3002/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!' }),
  });
  const body = await res.json();
  return body.accessToken || body.tokens?.accessToken || body.data?.accessToken;
}

const teacherToken = await login('teacher@knowmili.local');
const studentToken = await login('student@knowmili.local');
const teacherHeaders = { Authorization: `Bearer ${teacherToken}`, 'Content-Type': 'application/json' };
const studentHeaders = { Authorization: `Bearer ${studentToken}`, 'Content-Type': 'application/json' };
const students = await fetch('http://localhost:3002/api/v1/teacher-ecosystem/teacher/students', { headers: teacherHeaders }).then((r) => r.json());
const hub = await fetch('http://localhost:3002/api/v1/teacher-ecosystem/student/my-teachers', { headers: studentHeaders }).then((r) => r.json());
console.log(JSON.stringify({
  teacherStudents: (students.students || []).map((s) => ({
    contractId: s.contractId,
    name: s.student?.displayName,
    courseTitle: s.courseTitle,
  })),
  studentContracts: (hub.activeContracts || hub.contracts || []).map((c) => ({
    id: c.id || c._id,
    teacherId: c.teacherId,
    courseTitle: c.courseTitle,
    status: c.status,
  })),
  hubKeys: Object.keys(hub || {}),
}, null, 2));
