import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot 
} from 'firebase/firestore';
import {
  Users,
  BookOpen,
  Calendar,
  Award,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle,
  Plus,
  Search,
  Edit3,
  Trash2,
  FileText,
  Bell,
  ShieldCheck,
  UserCheck,
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  RefreshCw,
  Check,
  X,
  ClipboardList,
  SlidersHorizontal,
  Info,
  Trophy,
  MessageSquare,
  CalendarDays,
  Layers
} from 'lucide-react';

// ==========================================
// 1. KHỞI TẠO FIREBASE & CẤU HÌNH HỆ THỐNG
// ==========================================
const firebaseConfig = typeof __firebase_config !== 'undefined' 
  ? JSON.parse(__firebase_config) 
  : {
      apiKey: "demo-api-key",
      authDomain: "demo.firebaseapp.com",
      projectId: "demo-project",
      storageBucket: "demo.appspot.com",
      messagingSenderId: "123456789",
      appId: "1:123456789:web:abcdef"
    };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'ielts-writing-manager-v1';

// Hàm tính điểm Overall IELTS Writing chuẩn: Trung bình cộng 4 tiêu chí -> LÀM TRÒN XUỐNG theo nấc 0.5
const calculateIeltsWritingOverall = (tr, cc, lr, gra) => {
  const numTr = parseFloat(tr) || 0;
  const numCc = parseFloat(cc) || 0;
  const numLr = parseFloat(lr) || 0;
  const numGra = parseFloat(gra) || 0;
  const rawAvg = (numTr + numCc + numLr + numGra) / 4;
  // Làm tròn xuống theo nấc 0.5: nhân 2 -> Math.floor -> chia 2
  const floored = Math.floor((rawAvg + 1e-9) * 2) / 2;
  return {
    rawAverage: Number(rawAvg.toFixed(3)),
    overall: floored.toFixed(1)
  };
};

// Danh sách thang điểm IELTS hợp lệ (0.0 -> 9.0, bước 0.5)
const BAND_SCORES = Array.from({ length: 19 }, (_, i) => (i * 0.5).toFixed(1));

// Dữ liệu mẫu khởi tạo ban đầu
const INITIAL_SEED_DATA = {
  classes: [
    {
      id: 'class-ielts-writing-1',
      name: 'IELTS WRITING',
      level: 'Target 6.5 - 7.5',
      schedule: 'Thứ 3 & Thứ 7 (16:00 - 18:00)',
      room: 'Phòng Zoom A1 / Cơ sở 1',
      teacherName: 'Thầy Minh Quân',
      description: 'Chuyên sâu cấu trúc bài luận IELTS Writing Task 2: Opinion, Discussion, Problem-Solution & Two-part Question.',
      createdAt: '2026-11-20'
    },
    {
      id: 'class-ielts-intensive-2',
      name: 'IELTS WRITING INTENSIVE K12',
      level: 'Target 7.0+',
      schedule: 'Thứ 5 & Chủ Nhật (18:30 - 20:30)',
      room: 'Phòng B2 - Tầng 3',
      teacherName: 'Thầy Minh Quân',
      description: 'Luyện đề thực chiến Task 2 cường độ cao, tối ưu từ vựng học thuật (LR) và mạch lạc (CC).',
      createdAt: '2026-11-25'
    }
  ],
  students: [
    {
      id: 'st-1',
      classId: 'class-ielts-writing-1',
      fullName: 'Nguyễn Quỳnh Anh',
      school: 'THCS Nguyễn Du',
      dob: '10/12/2008',
      startDate: '01/12/2026',
      phone: '0912345678',
      conductPoints: 98,
      status: 'Đang học'
    },
    {
      id: 'st-2',
      classId: 'class-ielts-writing-1',
      fullName: 'Trần Hoàng Nam',
      school: 'THPT Chuyên Lê Hồng Phong',
      dob: '15/05/2008',
      startDate: '01/12/2026',
      phone: '0987654321',
      conductPoints: 95,
      status: 'Đang học'
    },
    {
      id: 'st-3',
      classId: 'class-ielts-writing-1',
      fullName: 'Lê Minh Thư',
      school: 'THPT Nguyễn Thị Minh Khai',
      dob: '22/08/2008',
      startDate: '03/12/2026',
      phone: '0909112233',
      conductPoints: 100,
      status: 'Đang học'
    },
    {
      id: 'st-4',
      classId: 'class-ielts-intensive-2',
      fullName: 'Phạm Gia Bảo',
      school: 'ĐH Kinh Tế TP.HCM',
      dob: '04/03/2006',
      startDate: '02/12/2026',
      phone: '0933445566',
      conductPoints: 92,
      status: 'Đang học'
    },
    {
      id: 'st-5',
      classId: 'class-ielts-intensive-2',
      fullName: 'Vũ Thảo Vy',
      school: 'THPT Gia Định',
      dob: '19/11/2008',
      startDate: '02/12/2026',
      phone: '0977889900',
      conductPoints: 97,
      status: 'Đang học'
    }
  ],
  assistants: [
    {
      id: 'ta-1',
      classId: 'class-ielts-writing-1',
      fullName: 'Trần Ngọc Hân (TA)',
      ieltsScore: '8.0 (Writing 7.5)',
      phone: '0944556677',
      duty: 'Chấm bài Task 2 nhóm 1 & Điểm danh đầu giờ'
    },
    {
      id: 'ta-2',
      classId: 'class-ielts-intensive-2',
      fullName: 'Đỗ Hoàng Phúc (TA)',
      ieltsScore: '8.5 (Writing 8.0)',
      phone: '0966778899',
      duty: 'Sửa lỗi ngữ pháp GRA & Theo dõi BTVN'
    }
  ],
  logs: [
    {
      id: 'log-1',
      classId: 'class-ielts-writing-1',
      month: '12/2026',
      sessionNumber: 1,
      timeRange: '16:00 - 18:00',
      dayOfWeek: 'Thứ 7',
      dateStr: '05/12',
      content: 'Phân tích dạng bài Agree or Disagree. Cách lập dàn ý 2 luận điểm chính (PEEL structure) cho chủ đề Education.',
      homework: 'Viết hoàn chỉnh Intro + 2 Body paragraphs cho đề: "University education should be free for all students."',
      attitude: '95% lớp tập trung cao, tương tác tốt khi brainstorm ý tưởng.',
      comment: 'Các bạn nắm chắc bố cục 4 đoạn. Cần chú ý tránh lặp từ "students" và "university".',
      note: 'Nộp bài trên hệ thống trước 20h thứ 3.'
    },
    {
      id: 'log-2',
      classId: 'class-ielts-writing-1',
      month: '12/2026',
      sessionNumber: 2,
      timeRange: '16:00 - 18:00',
      dayOfWeek: 'Thứ 3',
      dateStr: '08/12',
      content: 'Luyện kỹ năng viết Conclusion & Paraphrasing nâng cao. Sửa trực tiếp 3 bài mẫu của học sinh trên lớp.',
      homework: 'Hoàn thiện bài Full Essay Task 2 chủ đề Technology & Communication (tối thiểu 260 từ).',
      attitude: 'Đầy đủ sĩ số, Quỳnh Anh và Minh Thư xung phong sửa bài tích cực.',
      comment: 'Tiến bộ rõ ở tiêu chí Coherence & Cohesion nhờ dùng từ nối mượt mà hơn.',
      note: 'Buổi sau kiểm tra tiến độ 40 phút tại lớp.'
    },
    {
      id: 'log-3',
      classId: 'class-ielts-intensive-2',
      month: '12/2026',
      sessionNumber: 1,
      timeRange: '18:30 - 20:30',
      dayOfWeek: 'Chủ Nhật',
      dateStr: '06/12',
      content: 'Chiến thuật xử lý dạng Discuss Both Views and Give Your Opinion. Phân biệt quan điểm khách quan và chủ quan.',
      homework: 'Viết bài Essay chủ đề Environmental Protection (250-280 từ).',
      attitude: 'Nghiêm túc, hoàn thành 100% bài tập chuẩn bị.',
      comment: 'Vốn từ vựng tốt, cần kiểm soát cấu trúc câu phức để không mất điểm GRA.',
      note: 'Trợ giảng Hoàng Phúc đã gửi tài liệu Collocations.'
    }
  ],
  scores: [
    {
      id: 'sc-1',
      classId: 'class-ielts-writing-1',
      studentId: 'st-1',
      studentName: 'Nguyễn Quỳnh Anh',
      prompt: 'Some people think that university education should be free for everyone. To what extent do you agree or disagree?',
      tr: 6.5,
      cc: 6.5,
      lr: 6.0,
      gra: 6.5,
      rawAverage: 6.375,
      overall: '6.0',
      gradedBy: 'Thầy Minh Quân',
      feedback: 'Lập luận rõ ràng, bám sát đề bài (TR 6.5). Bố cục mạch lạc. Tuy nhiên trung bình 6.375 làm tròn xuống 6.0 do từ vựng (LR) còn lặp một số tính từ cơ bản. Cần bổ sung collocations học thuật.',
      updatedAt: '05/12/2026'
    },
    {
      id: 'sc-2',
      classId: 'class-ielts-writing-1',
      studentId: 'st-2',
      studentName: 'Trần Hoàng Nam',
      prompt: 'Some people think that university education should be free for everyone. To what extent do you agree or disagree?',
      tr: 7.0,
      cc: 6.5,
      lr: 7.0,
      gra: 6.5,
      rawAverage: 6.75,
      overall: '6.5',
      gradedBy: 'Trần Ngọc Hân (TA)',
      feedback: 'Ý tưởng sắc bén, dùng từ vựng chủ đề giáo dục rất tự nhiên (LR 7.0). Một vài câu phức bị thiếu mạo từ nên GRA dừng ở 6.5.',
      updatedAt: '05/12/2026'
    },
    {
      id: 'sc-3',
      classId: 'class-ielts-writing-1',
      studentId: 'st-3',
      studentName: 'Lê Minh Thư',
      prompt: 'Some people think that university education should be free for everyone. To what extent do you agree or disagree?',
      tr: 7.5,
      cc: 7.0,
      lr: 7.0,
      gra: 7.5,
      rawAverage: 7.25,
      overall: '7.0',
      gradedBy: 'Thầy Minh Quân',
      feedback: 'Bài viết xuất sắc, triển khai luận điểm sâu sắc, ngữ pháp đa dạng và chính xác cao.',
      updatedAt: '05/12/2026'
    }
  ],
  attendance: [
    {
      id: 'att-st-1-2026-12-05',
      classId: 'class-ielts-writing-1',
      studentId: 'st-1',
      date: '2026-12-05',
      status: 'present', // present | late | excused | unexcused
      note: 'Nộp bài đúng hạn (+2 điểm thi đua)'
    },
    {
      id: 'att-st-2-2026-12-05',
      classId: 'class-ielts-writing-1',
      studentId: 'st-2',
      date: '2026-12-05',
      status: 'late',
      note: 'Muộn 5 phút do kẹt xe'
    },
    {
      id: 'att-st-3-2026-12-05',
      classId: 'class-ielts-writing-1',
      studentId: 'st-3',
      date: '2026-12-05',
      status: 'present',
      note: 'Tích cực phát biểu xây dựng bài'
    }
  ],
  announcements: [
    {
      id: 'ann-1',
      classId: 'class-ielts-writing-1',
      title: 'Nhắc nhở hạn nộp bài IELTS Writing Task 2 - Đề số 02',
      content: 'Các bạn hoàn thành bài viết tối thiểu 250 từ và nộp trước 20:00 Thứ Ba tuần này để Trợ giảng Ngọc Hân chấm chi tiết 4 tiêu chí nhé!',
      author: 'Trần Ngọc Hân (Trợ giảng)',
      dutyTeam: 'Tổ 1 (Quỳnh Anh, Hoàng Nam) phụ trách tổng hợp từ vựng mới của buổi học.',
      createdAt: '05/12/2026 18:30',
      priority: 'high'
    },
    {
      id: 'ann-2',
      classId: 'all',
      title: 'Cập nhật quy tắc làm tròn điểm Overall IELTS Writing Task 2',
      content: 'Hệ thống sổ điểm áp dụng chuẩn làm tròn xuống theo nấc 0.5 của hội đồng thi IELTS (Ví dụ: trung bình 4 tiêu chí là 6.375 sẽ tính 6.0; 6.875 tính 6.5). Các em chú ý kéo đều cả 4 tiêu chí TR, CC, LR, GRA!',
      author: 'Thầy Minh Quân (Giáo viên)',
      dutyTeam: 'Ban cán sự các lớp nhắc nhở thành viên xem nhận xét chi tiết trong mục Sổ điểm.',
      createdAt: '01/12/2026 09:00',
      priority: 'normal'
    }
  ]
};

// ==========================================
// 2. COMPONENT CHÍNH CỦA ỨNG DỤNG
// ==========================================
export default function App() {
  // State xác thực & Phân quyền
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  // Vai trò hiện tại: 'teacher' (Giáo viên) | 'ta' (Trợ giảng) | 'student' (Học sinh)
  const [currentRole, setCurrentRole] = useState('teacher');
  const [selectedStudentProfileId, setSelectedStudentProfileId] = useState('st-1');

  // State điều hướng & bộ lọc toàn cục
  const [activeTab, setActiveTab] = useState('classes'); // classes | attendance | grades | logs | schedule
  const [selectedMonth, setSelectedMonth] = useState('12/2026');
  const [selectedClassId, setSelectedClassId] = useState('class-ielts-writing-1');
  const [classFilterDropdown, setClassFilterDropdown] = useState('all');

  // State dữ liệu đồng bộ Firestore
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [assistants, setAssistants] = useState([]);
  const [logs, setLogs] = useState([]);
  const [scores, setScores] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [isSyncing, setIsSyncing] = useState(true);
  const [toastMessage, setToastMessage] = useState(null);

  // State UI cho từng màn hình
  const [classDetailSubTab, setClassDetailSubTab] = useState('students'); // students | assistants | info
  const [studentSearch, setStudentSearch] = useState('');
  const [studentPage, setStudentPage] = useState(1);
  const STUDENTS_PER_PAGE = 8;

  // State cho Điểm danh
  const [attendanceDate, setAttendanceDate] = useState('2026-12-05');

  // State Modal thêm/sửa dữ liệu
  const [modalState, setModalState] = useState({ type: null, data: null });

  // Hàm hiển thị thông báo nổi (thay thế hoàn toàn alert/confirm)
  const showToast = (msg, type = 'success') => {
    setToastMessage({ msg, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Quyền hạn theo vai trò
  const permissions = useMemo(() => {
    return {
      canManageClasses: currentRole === 'teacher', // Chỉ Giáo viên được tạo/sửa/xóa lớp
      canManageStudents: currentRole === 'teacher', // Giáo viên quản lý danh sách học sinh
      canManageAssistants: currentRole === 'teacher', // Giáo viên phân công trợ giảng
      canTakeAttendance: currentRole === 'teacher' || currentRole === 'ta', // GV & TA điểm danh & thi đua
      canGradeWriting: currentRole === 'teacher' || currentRole === 'ta', // GV & TA chấm điểm Task 2
      canEditLogs: currentRole === 'teacher' || currentRole === 'ta', // GV & TA ghi nhật ký học tập
      canPostAnnouncement: currentRole === 'teacher' || currentRole === 'ta', // GV & TA đăng thông báo
      isReadOnly: currentRole === 'student' // Học sinh chỉ xem
    };
  }, [currentRole]);

  // ==========================================
  // 3. KẾT NỐI FIREBASE AUTH & FIRESTORE REALTIME
  // ==========================================
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Lỗi xác thực Firebase:', err);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Lắng nghe dữ liệu thời gian thực từ Firestore (tuân thủ nghiêm ngặt đường dẫn /artifacts/{appId}/public/data/...)
  useEffect(() => {
    if (!user) return;
    setIsSyncing(true);

    const colClasses = collection(db, 'artifacts', appId, 'public', 'data', 'classes');
    const colStudents = collection(db, 'artifacts', appId, 'public', 'data', 'students');
    const colAssistants = collection(db, 'artifacts', appId, 'public', 'data', 'assistants');
    const colLogs = collection(db, 'artifacts', appId, 'public', 'data', 'learning_logs');
    const colScores = collection(db, 'artifacts', appId, 'public', 'data', 'writing_scores');
    const colAttendance = collection(db, 'artifacts', appId, 'public', 'data', 'attendance');
    const colAnnouncements = collection(db, 'artifacts', appId, 'public', 'data', 'announcements');

    // Hàm nạp dữ liệu mẫu tự động nếu database đang trống
    const seedIfEmpty = async (snapshotDocs) => {
      if (snapshotDocs.length === 0) {
        try {
          for (const c of INITIAL_SEED_DATA.classes) {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'classes', c.id), c);
          }
          for (const s of INITIAL_SEED_DATA.students) {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', s.id), s);
          }
          for (const a of INITIAL_SEED_DATA.assistants) {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'assistants', a.id), a);
          }
          for (const l of INITIAL_SEED_DATA.logs) {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'learning_logs', l.id), l);
          }
          for (const sc of INITIAL_SEED_DATA.scores) {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'writing_scores', sc.id), sc);
          }
          for (const att of INITIAL_SEED_DATA.attendance) {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'attendance', att.id), att);
          }
          for (const ann of INITIAL_SEED_DATA.announcements) {
            await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'announcements', ann.id), ann);
          }
        } catch (e) {
          console.error('Lỗi khởi tạo dữ liệu mẫu:', e);
        }
      }
    };

    const unsubClasses = onSnapshot(
      colClasses,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (list.length === 0) {
          seedIfEmpty(list);
        } else {
          setClasses(list);
          setSelectedClassId((prev) => (list.some((c) => c.id === prev) ? prev : list[0].id));
        }
        setIsSyncing(false);
      },
      (err) => {
        console.error('Firestore classes error:', err);
        setIsSyncing(false);
      }
    );

    const unsubStudents = onSnapshot(
      colStudents,
      (snap) => setStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Firestore students error:', err)
    );

    const unsubAssistants = onSnapshot(
      colAssistants,
      (snap) => setAssistants(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Firestore assistants error:', err)
    );

    const unsubLogs = onSnapshot(
      colLogs,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.sessionNumber || 0) - (b.sessionNumber || 0));
        setLogs(list);
      },
      (err) => console.error('Firestore logs error:', err)
    );

    const unsubScores = onSnapshot(
      colScores,
      (snap) => setScores(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Firestore scores error:', err)
    );

    const unsubAttendance = onSnapshot(
      colAttendance,
      (snap) => setAttendance(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Firestore attendance error:', err)
    );

    const unsubAnnouncements = onSnapshot(
      colAnnouncements,
      (snap) => setAnnouncements(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error('Firestore announcements error:', err)
    );

    return () => {
      unsubClasses();
      unsubStudents();
      unsubAssistants();
      unsubLogs();
      unsubScores();
      unsubAttendance();
      unsubAnnouncements();
    };
  }, [user]);

  // ==========================================
  // 4. DỮ LIỆU ĐÃ LỌC & TỐI ƯU HIỆU NĂNG
  // ==========================================
  const currentClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || classes[0] || null,
    [classes, selectedClassId]
  );

  const visibleClasses = useMemo(() => {
    if (classFilterDropdown === 'all') return classes;
    return classes.filter((c) => c.id === classFilterDropdown);
  }, [classes, classFilterDropdown]);

  // Học sinh thuộc lớp đang chọn (hoặc tìm kiếm toàn bộ lớp nếu có từ khóa)
  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const baseList = q
      ? students
      : students.filter((s) => s.classId === currentClass?.id);
    if (!q) return baseList;
    return baseList.filter(
      (s) =>
        s.fullName?.toLowerCase().includes(q) ||
        s.phone?.toLowerCase().includes(q) ||
        s.school?.toLowerCase().includes(q)
    );
  }, [students, currentClass, studentSearch]);

  // Phân trang cho danh sách học sinh (hỗ trợ > 2000 học viên mượt mà)
  const totalStudentPages = Math.max(1, Math.ceil(filteredStudents.length / STUDENTS_PER_PAGE));
  const paginatedStudents = useMemo(() => {
    const start = (studentPage - 1) * STUDENTS_PER_PAGE;
    return filteredStudents.slice(start, start + STUDENTS_PER_PAGE);
  }, [filteredStudents, studentPage]);

  useEffect(() => {
    setStudentPage(1);
  }, [studentSearch, selectedClassId]);

  const currentClassAssistants = useMemo(
    () => assistants.filter((a) => a.classId === currentClass?.id),
    [assistants, currentClass]
  );

  const currentClassLogs = useMemo(
    () =>
      logs.filter(
        (l) => l.classId === currentClass?.id && (!selectedMonth || l.month === selectedMonth)
      ),
    [logs, currentClass, selectedMonth]
  );

  const currentClassScores = useMemo(() => {
    const list = scores.filter((sc) => sc.classId === currentClass?.id);
    if (currentRole === 'student') {
      return list.filter((sc) => sc.studentId === selectedStudentProfileId);
    }
    return list;
  }, [scores, currentClass, currentRole, selectedStudentProfileId]);

  // ==========================================
  // 5. CÁC HÀM THAO TÁC CRUD VỚI FIRESTORE
  // ==========================================
  const handleSaveClass = async (formData) => {
    if (!user || !permissions.canManageClasses) return;
    try {
      if (formData.id) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'classes', formData.id), {
          name: formData.name,
          level: formData.level,
          schedule: formData.schedule,
          room: formData.room,
          teacherName: formData.teacherName,
          description: formData.description
        });
        showToast('Đã cập nhật thông tin lớp học thành công!');
      } else {
        const newRef = await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'classes'), {
          name: formData.name,
          level: formData.level || 'IELTS Writing Task 2',
          schedule: formData.schedule || 'Thứ 2 & Thứ 5 (18:00 - 20:00)',
          room: formData.room || 'Phòng học trực tuyến',
          teacherName: formData.teacherName || 'Giáo viên phụ trách',
          description: formData.description || '',
          createdAt: new Date().toLocaleDateString('vi-VN')
        });
        setSelectedClassId(newRef.id);
        showToast('Đã tạo lớp học mới!');
      }
      setModalState({ type: null, data: null });
    } catch (e) {
      showToast('Có lỗi xảy ra khi lưu lớp học.', 'error');
    }
  };

  const handleDeleteClass = async (classId) => {
    if (!user || !permissions.canManageClasses) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'classes', classId));
      showToast('Đã xóa lớp học khỏi hệ thống.');
      setModalState({ type: null, data: null });
    } catch (e) {
      showToast('Không thể xóa lớp học.', 'error');
    }
  };

  const handleSaveStudent = async (formData) => {
    if (!user || !permissions.canManageStudents) return;
    try {
      if (formData.id) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', formData.id), {
          fullName: formData.fullName,
          school: formData.school,
          dob: formData.dob,
          startDate: formData.startDate,
          phone: formData.phone,
          status: formData.status || 'Đang học'
        });
        showToast('Đã cập nhật hồ sơ học sinh!');
      } else {
        await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'students'), {
          classId: currentClass.id,
          fullName: formData.fullName,
          school: formData.school,
          dob: formData.dob,
          startDate: formData.startDate || new Date().toLocaleDateString('vi-VN'),
          phone: formData.phone,
          conductPoints: 100,
          status: 'Đang học'
        });
        showToast('Đã thêm học sinh vào lớp!');
      }
      setModalState({ type: null, data: null });
    } catch (e) {
      showToast('Lỗi khi lưu thông tin học sinh.', 'error');
    }
  };

  const handleDeleteStudent = async (studentId) => {
    if (!user || !permissions.canManageStudents) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', studentId));
      showToast('Đã xóa học sinh khỏi danh sách.');
    } catch (e) {
      showToast('Không thể xóa học sinh.', 'error');
    }
  };

  const handleSaveAssistant = async (formData) => {
    if (!user || !permissions.canManageAssistants) return;
    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'assistants'), {
        classId: currentClass.id,
        fullName: formData.fullName,
        ieltsScore: formData.ieltsScore,
        phone: formData.phone,
        duty: formData.duty
      });
      showToast('Đã phân công Trợ giảng cho lớp!');
      setModalState({ type: null, data: null });
    } catch (e) {
      showToast('Lỗi khi thêm trợ giảng.', 'error');
    }
  };

  const handleSaveWritingScore = async (formData) => {
    if (!user || !permissions.canGradeWriting) return;
    const { rawAverage, overall } = calculateIeltsWritingOverall(
      formData.tr,
      formData.cc,
      formData.lr,
      formData.gra
    );
    const targetStudent = students.find((s) => s.id === formData.studentId);
    const payload = {
      classId: currentClass.id,
      studentId: formData.studentId,
      studentName: targetStudent ? targetStudent.fullName : formData.studentName,
      prompt: formData.prompt,
      tr: parseFloat(formData.tr),
      cc: parseFloat(formData.cc),
      lr: parseFloat(formData.lr),
      gra: parseFloat(formData.gra),
      rawAverage,
      overall,
      gradedBy: currentRole === 'teacher' ? 'Thầy Minh Quân (GV)' : 'Trợ giảng lớp',
      feedback: formData.feedback,
      updatedAt: new Date().toLocaleDateString('vi-VN')
    };

    try {
      if (formData.id) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'writing_scores', formData.id), payload);
        showToast(`Đã cập nhật điểm IELTS Writing Task 2 (Overall ${overall})!`);
      } else {
        await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'writing_scores'), payload);
        showToast(`Đã lưu bảng điểm mới (Overall ${overall})!`);
      }
      setModalState({ type: null, data: null });
    } catch (e) {
      showToast('Lỗi khi lưu điểm số.', 'error');
    }
  };

  const handleSaveLearningLog = async (formData) => {
    if (!user || !permissions.canEditLogs) return;
    const payload = {
      classId: currentClass.id,
      month: selectedMonth,
      sessionNumber: Number(formData.sessionNumber),
      timeRange: formData.timeRange,
      dayOfWeek: formData.dayOfWeek,
      dateStr: formData.dateStr,
      content: formData.content,
      homework: formData.homework,
      attitude: formData.attitude,
      comment: formData.comment,
      note: formData.note
    };

    try {
      if (formData.id) {
        await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'learning_logs', formData.id), payload);
        showToast('Đã cập nhật Nhật ký học tập!');
      } else {
        await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'learning_logs'), payload);
        showToast('Đã thêm buổi học mới vào Nhật ký!');
      }
      setModalState({ type: null, data: null });
    } catch (e) {
      showToast('Lỗi khi lưu nhật ký học tập.', 'error');
    }
  };

  const handleUpdateAttendance = async (studentId, status, noteText = '') => {
    if (!user || !permissions.canTakeAttendance) return;
    const docId = `att-${studentId}-${attendanceDate}`;
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'attendance', docId), {
        classId: currentClass.id,
        studentId,
        date: attendanceDate,
        status,
        note: noteText
      });
      showToast('Đã đồng bộ trạng thái điểm danh!');
    } catch (e) {
      showToast('Lỗi cập nhật điểm danh.', 'error');
    }
  };

  const handleAdjustConductPoints = async (student, delta) => {
    if (!user || !permissions.canTakeAttendance) return;
    const nextPoints = Math.max(0, Math.min(150, (student.conductPoints ?? 100) + delta));
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'students', student.id), {
        conductPoints: nextPoints
      });
      showToast(
        `${delta > 0 ? 'Cộng' : 'Trừ'} ${Math.abs(delta)} điểm thi đua cho ${student.fullName} (Hiện tại: ${nextPoints})`
      );
    } catch (e) {
      showToast('Lỗi cập nhật điểm thi đua.', 'error');
    }
  };

  const handleCreateAnnouncement = async (formData) => {
    if (!user || !permissions.canPostAnnouncement) return;
    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'announcements'), {
        classId: formData.classId || currentClass.id,
        title: formData.title,
        content: formData.content,
        dutyTeam: formData.dutyTeam,
        author: currentRole === 'teacher' ? 'Thầy Minh Quân (Giáo viên)' : 'Trợ giảng lớp',
        createdAt: new Date().toLocaleString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        }),
        priority: formData.priority || 'normal'
      });
      showToast('Đã đăng thông báo mới lên bảng tin lớp!');
      setModalState({ type: null, data: null });
    } catch (e) {
      showToast('Lỗi khi đăng thông báo.', 'error');
    }
  };

  // ==========================================
  // 6. CÁC THÀNH PHẦN GIAO DIỆN PHỤ TRỢ
  // ==========================================
  const monthsList = ['11/2026', '12/2026', '01/2027', '02/2027'];
  const handlePrevMonth = () => {
    const idx = monthsList.indexOf(selectedMonth);
    if (idx > 0) setSelectedMonth(monthsList[idx - 1]);
  };
  const handleNextMonth = () => {
    const idx = monthsList.indexOf(selectedMonth);
    if (idx < monthsList.length - 1) setSelectedMonth(monthsList[idx + 1]);
  };

  // Nền phong cảnh thiên nhiên xanh tươi mát bằng SVG nghệ thuật tích hợp sẵn (không bao giờ lỗi mạng)
  const NatureBackground = () => (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none">
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-50 via-teal-50 to-green-100" />
      <svg
        className="absolute inset-0 w-full h-full object-cover opacity-85"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d1fae5" />
            <stop offset="50%" stopColor="#ecfdf5" />
            <stop offset="100%" stopColor="#a7f3d0" />
          </linearGradient>
          <linearGradient id="hill1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id="hill2" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#6ee7b7" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a7f3d0" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.3" />
          </linearGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#skyGrad)" />
        {/* Ánh nắng dịu nhẹ */}
        <circle cx="1180" cy="140" r="140" fill="#fef08a" opacity="0.45" />
        <circle cx="1180" cy="140" r="220" fill="#bbf7d0" opacity="0.3" />
        {/* Mây bồng bềnh */}
        <path
          d="M120,160 Q160,110 220,130 Q270,90 330,135 Q380,130 390,175 L100,175 Z"
          fill="#ffffff"
          opacity="0.65"
        />
        <path
          d="M780,110 Q830,70 890,95 Q940,65 990,105 L760,115 Z"
          fill="#ffffff"
          opacity="0.55"
        />
        {/* Đồi xanh xa */}
        <path
          d="M0,560 Q320,410 680,520 T1440,460 L1440,900 L0,900 Z"
          fill="url(#hill2)"
        />
        {/* Đồi cỏ tươi sáng gần */}
        <path
          d="M0,640 Q420,510 860,620 T1440,560 L1440,900 L0,900 Z"
          fill="url(#hill1)"
        />
        {/* Dòng suối/bờ biển xanh ngọc */}
        <path
          d="M0,730 Q380,680 760,740 T1440,710 L1440,900 L0,900 Z"
          fill="url(#waterGrad)"
        />
      </svg>
    </div>
  );

  // ==========================================
  // 7. RENDER GIAO DIỆN CHÍNH
  // ==========================================
  return (
    <div className="min-h-screen text-slate-800 font-sans flex flex-col md:flex-row relative selection:bg-emerald-200 selection:text-emerald-900">
      <NatureBackground />

      {/* Thông báo Toast góc trên */}
      {toastMessage && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl backdrop-blur-md border transition-all duration-300 ${
            toastMessage.type === 'error'
              ? 'bg-red-500/90 text-white border-red-300'
              : 'bg-emerald-600/95 text-white border-emerald-300'
          }`}
        >
          {toastMessage.type === 'error' ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          )}
          <span className="text-sm font-medium">{toastMessage.msg}</span>
        </div>
      )}

      {/* ==========================================
          SIDEBAR DỌC CỐ ĐỊNH BÊN TRÁI (THEO ẢNH MẪU)
         ========================================== */}
      <aside className="w-full md:w-20 bg-white/80 backdrop-blur-xl border-b md:border-b-0 md:border-r border-emerald-200/70 shadow-sm flex md:flex-col items-center justify-between px-3 py-2.5 md:py-5 z-30 shrink-0">
        {/* Logo thương hiệu xanh lá sáng */}
        <div className="flex items-center gap-3 md:flex-col">
          <div
            onClick={() => setActiveTab('classes')}
            className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-green-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 cursor-pointer hover:scale-105 transition-transform"
            title="IELTS Writing Class Manager"
          >
            <Sparkles className="w-6 h-6" />
          </div>

          {/* Huy hiệu vai trò hiện tại */}
          <div
            className="hidden md:flex w-10 h-10 rounded-full bg-emerald-600 text-white font-bold text-sm items-center justify-center shadow-md ring-2 ring-emerald-200"
            title={
              currentRole === 'teacher'
                ? 'Vai trò: Giáo viên'
                : currentRole === 'ta'
                ? 'Vai trò: Trợ giảng'
                : 'Vai trò: Học sinh'
            }
          >
            {currentRole === 'teacher' ? 'GV' : currentRole === 'ta' ? 'TA' : 'HS'}
          </div>
        </div>

        {/* Các nút điều hướng chính */}
        <nav className="flex md:flex-col items-center gap-1.5 sm:gap-2.5 overflow-x-auto py-1">
          {[
            {
              id: 'classes',
              icon: Layers,
              label: 'Lớp học & Học sinh'
            },
            {
              id: 'attendance',
              icon: UserCheck,
              label: 'Điểm danh & Thi đua'
            },
            {
              id: 'grades',
              icon: Award,
              label: 'Sổ điểm Writing Task 2'
            },
            {
              id: 'logs',
              icon: BookOpen,
              label: 'Nhật ký học tập'
            },
            {
              id: 'schedule',
              icon: CalendarDays,
              label: 'Lịch học, Trực nhật & Thông báo'
            }
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                title={item.label}
                className={`group relative p-3 rounded-2xl transition-all duration-200 flex items-center justify-center ${
                  isActive
                    ? 'bg-emerald-100/90 text-emerald-700 shadow-sm ring-1 ring-emerald-400/50'
                    : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                {/* Tooltip tiếng Việt hiện khi hover trên desktop */}
                <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity fixed left-24 bg-slate-800 text-white text-xs font-medium px-3 py-1.5 rounded-xl shadow-lg whitespace-nowrap z-50">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Trạng thái đồng bộ trực tuyến ở đáy sidebar */}
        <div className="hidden md:flex flex-col items-center gap-2">
          <div
            className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600"
            title={isSyncing ? 'Đang đồng bộ dữ liệu...' : 'Đã đồng bộ trực tuyến thời gian thực'}
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          </div>
        </div>
      </aside>

      {/* ==========================================
          KHU VỰC NỘI DUNG CHÍNH
         ========================================== */}
      <main className="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1600px] w-full mx-auto flex flex-col gap-5 overflow-x-hidden">
        {/* THANH HEADER GLASSMORPHISM + CHUYỂN ĐỔI VAI TRÒ + BỘ CHỌN THÁNG */}
        <header className="bg-white/80 backdrop-blur-md border border-white/80 rounded-3xl px-5 py-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-emerald-900 uppercase">
                QUẢN LÝ LỚP HỌC IELTS WRITING
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 border border-emerald-300/60">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Đồng bộ trực tuyến ({students.length} học viên)
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Chuyên biệt IELTS Writing Task 2 • Sổ điểm 4 tiêu chí chuẩn làm tròn xuống & Nhật ký học tập trực tuyến.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Thanh chuyển đổi nhanh 3 vai trò để test phân quyền ngay lập tức */}
            <div className="bg-emerald-50/90 border border-emerald-200/80 p-1 rounded-2xl flex items-center gap-1">
              {[
                { id: 'teacher', label: 'Giáo viên', icon: ShieldCheck },
                { id: 'ta', label: 'Trợ giảng', icon: UserCheck },
                { id: 'student', label: 'Học sinh', icon: GraduationCap }
              ].map((role) => {
                const RIcon = role.icon;
                const active = currentRole === role.id;
                return (
                  <button
                    key={role.id}
                    onClick={() => {
                      setCurrentRole(role.id);
                      showToast(`Đã chuyển sang chế độ: ${role.label}`);
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                      active
                        ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-emerald-700 hover:bg-white/60'
                    }`}
                  >
                    <RIcon className="w-3.5 h-3.5" />
                    <span>{role.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Nếu đang ở vai trò Học sinh, cho phép chọn học sinh đang xem */}
            {currentRole === 'student' && students.length > 0 && (
              <select
                value={selectedStudentProfileId}
                onChange={(e) => setSelectedStudentProfileId(e.target.value)}
                className="bg-white/90 border border-emerald-300 text-emerald-900 text-xs font-semibold rounded-2xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    Xem dưới tên: {s.fullName}
                  </option>
                ))}
              </select>
            )}

            {/* Bộ chọn Tháng/Năm giống góc phải ảnh mẫu */}
            <div className="bg-white/90 border border-emerald-200 rounded-full px-3 py-1.5 flex items-center gap-3 shadow-sm">
              <button
                onClick={handlePrevMonth}
                className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-full transition"
                title="Tháng trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs sm:text-sm font-bold text-emerald-800 min-w-[92px] text-center">
                Tháng {selectedMonth}
              </span>
              <button
                onClick={handleNextMonth}
                className="p-1 text-emerald-700 hover:bg-emerald-50 rounded-full transition"
                title="Tháng sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* ==========================================
            MÀN HÌNH 1: QUẢN LÝ LỚP HỌC & HỌC SINH (BỐ CỤC GIỐNG ẢNH 1)
           ========================================== */}
        {activeTab === 'classes' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* CỘT TRÁI (3/12): BỘ LỌC LỚP + NÚT TẠO LỚP + DANH SÁCH THẺ LỚP */}
            <div className="lg:col-span-3 flex flex-col gap-3">
              <div className="bg-white/80 backdrop-blur-md border border-white/80 rounded-3xl p-4 shadow-sm flex flex-col gap-3">
                <select
                  value={classFilterDropdown}
                  onChange={(e) => setClassFilterDropdown(e.target.value)}
                  className="w-full bg-white border border-emerald-200 rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  <option value="all">Tất cả các lớp ({classes.length})</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {/* Nút + Tạo lớp chỉ hiện với Giáo viên */}
                {permissions.canManageClasses ? (
                  <button
                    onClick={() => setModalState({ type: 'class', data: null })}
                    className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600 text-white font-bold text-sm shadow-md shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                    <span>Tạo lớp</span>
                  </button>
                ) : (
                  <div className="text-xs text-center text-emerald-700 bg-emerald-50/90 border border-emerald-200 rounded-2xl py-2 px-3">
                    {currentRole === 'ta'
                      ? 'Chế độ Trợ giảng: Xem danh sách lớp'
                      : 'Chế độ Học sinh: Xem thông tin lớp'}
                  </div>
                )}

                {/* Danh sách các thẻ lớp học */}
                <div className="flex flex-col gap-2.5 mt-1 max-h-[520px] overflow-y-auto pr-0.5">
                  {visibleClasses.map((cls) => {
                    const count = students.filter((s) => s.classId === cls.id).length;
                    const isSelected = cls.id === currentClass?.id;
                    return (
                      <div
                        key={cls.id}
                        onClick={() => setSelectedClassId(cls.id)}
                        className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                          isSelected
                            ? 'bg-emerald-50/95 border-emerald-400 shadow-sm ring-2 ring-emerald-400/30'
                            : 'bg-white/75 border-slate-200/80 hover:bg-white hover:border-emerald-300'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${
                              isSelected ? 'bg-emerald-500' : 'bg-emerald-300'
                            }`}
                          />
                          <div className="min-w-0">
                            <h3 className="font-bold text-sm text-slate-800 truncate">
                              {cls.name}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              {cls.level} • {count} học sinh
                            </p>
                          </div>
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* CỘT PHẢI (9/12): CHI TIẾT LỚP ĐƯỢC CHỌN & BẢNG HỌC SINH */}
            <div className="lg:col-span-9 bg-white/85 backdrop-blur-md border border-white/90 rounded-3xl p-5 sm:p-6 shadow-sm">
              {currentClass ? (
                <>
                  {/* Header tên lớp & nút Chỉnh sửa / Xóa lớp (chỉ Giáo viên) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-100">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="w-3.5 h-3.5 rounded-full bg-emerald-400" />
                      <h2 className="text-xl sm:text-2xl font-extrabold text-emerald-900">
                        {currentClass.name}
                      </h2>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                        IELTS Writing Task 2
                      </span>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-teal-100 text-teal-800">
                        {currentClass.level}
                      </span>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                        {students.filter((s) => s.classId === currentClass.id).length} học sinh
                      </span>
                    </div>

                    {permissions.canManageClasses && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setModalState({ type: 'class', data: currentClass })}
                          className="px-3.5 py-2 rounded-full border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Chỉnh sửa lớp</span>
                        </button>
                        <button
                          onClick={() => setModalState({ type: 'confirmDeleteClass', data: currentClass })}
                          className="px-3.5 py-2 rounded-full border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa lớp</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Các Tab con: Học sinh | Trợ giảng | Thông tin lớp */}
                  <div className="flex items-center gap-6 border-b border-slate-200/80 mt-3">
                    {[
                      {
                        id: 'students',
                        label: `Học sinh (${students.filter((s) => s.classId === currentClass.id).length})`
                      },
                      {
                        id: 'assistants',
                        label: `Trợ giảng (${currentClassAssistants.length})`
                      },
                      {
                        id: 'info',
                        label: 'Thông tin lớp'
                      }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setClassDetailSubTab(tab.id)}
                        className={`pb-3 text-sm font-bold border-b-2 transition-all ${
                          classDetailSubTab === tab.id
                            ? 'border-emerald-600 text-emerald-700'
                            : 'border-transparent text-slate-500 hover:text-emerald-600'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* NỘI DUNG TAB CON 1: DANH SÁCH HỌC SINH */}
                  {classDetailSubTab === 'students' && (
                    <div className="mt-5 flex flex-col gap-4">
                      {/* Thanh tìm kiếm & các nút hành động */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={studentSearch}
                            onChange={(e) => setStudentSearch(e.target.value)}
                            placeholder="Tìm học sinh ở tất cả các lớp theo tên, số điện thoại, trường học..."
                            className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                          />
                        </div>

                        {permissions.canManageStudents && (
                          <button
                            onClick={() => setModalState({ type: 'student', data: null })}
                            className="px-4 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm transition shrink-0"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Thêm học sinh</span>
                          </button>
                        )}
                      </div>

                      {/* Bảng danh sách học sinh (Đã loại bỏ hoàn toàn cột Học phí) */}
                      <div className="overflow-x-auto rounded-2xl border border-emerald-200/80 shadow-xs">
                        <table className="w-full text-left border-collapse min-w-[780px]">
                          <thead>
                            <tr className="bg-emerald-100/85 text-emerald-900 text-xs font-extrabold uppercase tracking-wider border-b border-emerald-200">
                              <th className="py-3.5 px-4 text-center w-14">STT</th>
                              <th className="py-3.5 px-4">Họ và tên</th>
                              <th className="py-3.5 px-4">Trường học</th>
                              <th className="py-3.5 px-4">Ngày sinh</th>
                              <th className="py-3.5 px-4">Ngày bắt đầu</th>
                              <th className="py-3.5 px-4">SĐT</th>
                              <th className="py-3.5 px-4 text-center">Điểm thi đua</th>
                              {permissions.canManageStudents && (
                                <th className="py-3.5 px-4 text-center">Thao tác</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-emerald-100 bg-white/90 text-sm">
                            {paginatedStudents.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={permissions.canManageStudents ? 8 : 7}
                                  className="py-8 text-center text-slate-400"
                                >
                                  Chưa có học sinh nào phù hợp với tìm kiếm.
                                </td>
                              </tr>
                            ) : (
                              paginatedStudents.map((st, idx) => {
                                const stt = (studentPage - 1) * STUDENTS_PER_PAGE + idx + 1;
                                const classObj = classes.find((c) => c.id === st.classId);
                                return (
                                  <tr
                                    key={st.id}
                                    className="hover:bg-emerald-50/60 transition-colors"
                                  >
                                    <td className="py-3.5 px-4 text-center font-semibold text-slate-600">
                                      {stt}
                                    </td>
                                    <td className="py-3.5 px-4 font-bold text-slate-800">
                                      <div>{st.fullName}</div>
                                      {studentSearch && classObj && (
                                        <span className="text-[11px] font-medium text-emerald-600">
                                          Lớp: {classObj.name}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-3.5 px-4 text-slate-600">{st.school}</td>
                                    <td className="py-3.5 px-4 text-slate-600">{st.dob}</td>
                                    <td className="py-3.5 px-4 text-slate-600">{st.startDate}</td>
                                    <td className="py-3.5 px-4 font-medium text-slate-700">
                                      {st.phone}
                                    </td>
                                    <td className="py-3.5 px-4 text-center">
                                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                                        <Trophy className="w-3 h-3 text-emerald-600" />
                                        {st.conductPoints ?? 100} đ
                                      </span>
                                    </td>
                                    {permissions.canManageStudents && (
                                      <td className="py-3.5 px-4">
                                        <div className="flex items-center justify-center gap-1.5">
                                          <button
                                            onClick={() =>
                                              setModalState({ type: 'student', data: st })
                                            }
                                            className="p-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                                            title="Sửa thông tin"
                                          >
                                            <Edit3 className="w-4 h-4" />
                                          </button>
                                          <button
                                            onClick={() => handleDeleteStudent(st.id)}
                                            className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                                            title="Xóa học sinh"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>

                      {/* Thanh phân trang tối ưu cho > 2000 người dùng */}
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                        <span>
                          Hiển thị <b>{paginatedStudents.length}</b> /{' '}
                          <b>{filteredStudents.length}</b> học sinh
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            disabled={studentPage <= 1}
                            onClick={() => setStudentPage((p) => Math.max(1, p - 1))}
                            className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-white disabled:opacity-40 hover:bg-emerald-50 font-semibold text-emerald-800"
                          >
                            Trước
                          </button>
                          <span className="px-3 py-1.5 font-bold text-emerald-800">
                            Trang {studentPage} / {totalStudentPages}
                          </span>
                          <button
                            disabled={studentPage >= totalStudentPages}
                            onClick={() =>
                              setStudentPage((p) => Math.min(totalStudentPages, p + 1))
                            }
                            className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-white disabled:opacity-40 hover:bg-emerald-50 font-semibold text-emerald-800"
                          >
                            Sau
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* NỘI DUNG TAB CON 2: TRỢ GIẢNG (TA) */}
                  {classDetailSubTab === 'assistants' && (
                    <div className="mt-5 flex flex-col gap-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm text-slate-600">
                          Trợ giảng phụ trách chấm bài IELTS Writing Task 2, điểm danh và ghi nhật ký buổi học.
                        </p>
                        {permissions.canManageAssistants && (
                          <button
                            onClick={() => setModalState({ type: 'assistant', data: null })}
                            className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
                          >
                            <Plus className="w-4 h-4" />
                            <span>Phân công Trợ giảng</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {currentClassAssistants.length === 0 ? (
                          <div className="col-span-2 py-8 text-center text-slate-400 bg-emerald-50/40 rounded-2xl border border-dashed border-emerald-200">
                            Chưa có trợ giảng nào được phân công cho lớp này.
                          </div>
                        ) : (
                          currentClassAssistants.map((ta) => (
                            <div
                              key={ta.id}
                              className="p-4 rounded-2xl bg-gradient-to-br from-white to-emerald-50/80 border border-emerald-200 flex items-start justify-between gap-3"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-600 text-white">
                                    TA
                                  </span>
                                  <h4 className="font-bold text-slate-800">{ta.fullName}</h4>
                                </div>
                                <p className="text-xs font-semibold text-emerald-700 mt-1.5">
                                  Chứng chỉ: {ta.ieltsScore}
                                </p>
                                <p className="text-xs text-slate-600 mt-1">
                                  Nhiệm vụ: {ta.duty}
                                </p>
                                <p className="text-xs text-slate-500 mt-1">SĐT: {ta.phone}</p>
                              </div>
                              {permissions.canManageAssistants && (
                                <button
                                  onClick={async () => {
                                    await deleteDoc(
                                      doc(db, 'artifacts', appId, 'public', 'data', 'assistants', ta.id)
                                    );
                                    showToast('Đã gỡ trợ giảng khỏi lớp.');
                                  }}
                                  className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-50"
                                  title="Gỡ trợ giảng"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* NỘI DUNG TAB CON 3: THÔNG TIN LỚP */}
                  {classDetailSubTab === 'info' && (
                    <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                        <span className="text-xs font-bold uppercase text-emerald-700">
                          Giáo viên phụ trách
                        </span>
                        <p className="text-base font-bold text-slate-800 mt-1">
                          {currentClass.teacherName}
                        </p>
                      </div>
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                        <span className="text-xs font-bold uppercase text-emerald-700">
                          Lịch học cố định
                        </span>
                        <p className="text-base font-bold text-slate-800 mt-1">
                          {currentClass.schedule}
                        </p>
                      </div>
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                        <span className="text-xs font-bold uppercase text-emerald-700">
                          Phòng học / Hình thức
                        </span>
                        <p className="text-base font-bold text-slate-800 mt-1">
                          {currentClass.room}
                        </p>
                      </div>
                      <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                        <span className="text-xs font-bold uppercase text-emerald-700">
                          Mục tiêu đầu ra
                        </span>
                        <p className="text-base font-bold text-slate-800 mt-1">
                          {currentClass.level}
                        </p>
                      </div>
                      <div className="md:col-span-2 p-4 rounded-2xl bg-white border border-emerald-200">
                        <span className="text-xs font-bold uppercase text-emerald-700">
                          Mô tả chương trình học
                        </span>
                        <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                          {currentClass.description || 'Chưa có mô tả chi tiết.'}
                        </p>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-12 text-center text-slate-500">
                  Vui lòng chọn hoặc tạo một lớp học mới.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==========================================
            MÀN HÌNH 2: ĐIỂM DANH & THI ĐUA LỚP HỌC
           ========================================== */}
        {activeTab === 'attendance' && (
          <div className="bg-white/85 backdrop-blur-md border border-white/90 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col gap-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-emerald-100">
              <div>
                <h2 className="text-xl font-extrabold text-emerald-900 flex items-center gap-2">
                  <UserCheck className="w-6 h-6 text-emerald-600" />
                  <span>Điểm danh & Theo dõi Thi đua — {currentClass?.name}</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Giáo viên và Trợ giảng cập nhật chuyên cần từng buổi học và cộng/trừ điểm nề nếp, hoàn thành bài viết.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="bg-white border border-emerald-300 rounded-2xl px-3.5 py-2 text-sm font-bold text-emerald-900"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="bg-white border border-emerald-300 rounded-2xl px-3.5 py-2 text-sm font-semibold text-slate-700"
                />
              </div>
            </div>

            {/* Bảng điểm danh & thi đua */}
            <div className="overflow-x-auto rounded-2xl border border-emerald-200">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-emerald-100/90 text-emerald-900 text-xs font-extrabold uppercase">
                    <th className="py-3.5 px-4 text-center w-14">STT</th>
                    <th className="py-3.5 px-4">Học sinh</th>
                    <th className="py-3.5 px-4 text-center">Trạng thái điểm danh ({attendanceDate})</th>
                    <th className="py-3.5 px-4 text-center">Điểm thi đua</th>
                    <th className="py-3.5 px-4">Ghi chú chuyên cần</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-100 bg-white/95 text-sm">
                  {students
                    .filter((s) => s.classId === currentClass?.id)
                    .map((st, index) => {
                      const record = attendance.find(
                        (a) => a.studentId === st.id && a.date === attendanceDate
                      );
                      const status = record?.status || 'present';
                      return (
                        <tr key={st.id} className="hover:bg-emerald-50/50">
                          <td className="py-3.5 px-4 text-center font-semibold">{index + 1}</td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-800">{st.fullName}</div>
                            <div className="text-xs text-slate-500">{st.school}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              {[
                                { id: 'present', label: 'Có mặt', color: 'emerald' },
                                { id: 'late', label: 'Muộn', color: 'amber' },
                                { id: 'excused', label: 'Có phép', color: 'sky' },
                                { id: 'unexcused', label: 'Vắng KP', color: 'rose' }
                              ].map((opt) => {
                                const active = status === opt.id;
                                const colorMap = {
                                  emerald: active
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400',
                                  amber: active
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400',
                                  sky: active
                                    ? 'bg-sky-600 text-white border-sky-600'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-sky-400',
                                  rose: active
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-rose-400'
                                };
                                return (
                                  <button
                                    key={opt.id}
                                    disabled={!permissions.canTakeAttendance}
                                    onClick={() =>
                                      handleUpdateAttendance(st.id, opt.id, record?.note || '')
                                    }
                                    className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition ${
                                      colorMap[opt.color]
                                    } disabled:cursor-default`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-center gap-2">
                              {permissions.canTakeAttendance && (
                                <button
                                  onClick={() => handleAdjustConductPoints(st, -2)}
                                  className="w-7 h-7 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold text-xs"
                                  title="Trừ 2 điểm thi đua"
                                >
                                  -2
                                </button>
                              )}
                              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-xs min-w-[60px] text-center">
                                {st.conductPoints ?? 100} đ
                              </span>
                              {permissions.canTakeAttendance && (
                                <button
                                  onClick={() => handleAdjustConductPoints(st, 2)}
                                  className="w-7 h-7 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-700 font-bold text-xs"
                                  title="Cộng 2 điểm thi đua"
                                >
                                  +2
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600">
                            {record?.note || 'Chưa có ghi chú'}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==========================================
            MÀN HÌNH 3: SỔ ĐIỂM IELTS WRITING TASK 2 (4 TIÊU CHÍ + LÀM TRÒN XUỐNG)
           ========================================== */}
        {activeTab === 'grades' && (
          <div className="bg-white/85 backdrop-blur-md border border-white/90 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col gap-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-emerald-100">
              <div>
                <h2 className="text-xl font-extrabold text-emerald-900 flex items-center gap-2">
                  <Award className="w-6 h-6 text-emerald-600" />
                  <span>Sổ Điểm IELTS Writing Task 2 — {currentClass?.name}</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Quy tắc tính điểm chuẩn IELTS: Trung bình cộng 4 tiêu chí{' '}
                  <span className="font-bold text-emerald-700">(TR + CC + LR + GRA) / 4</span> và{' '}
                  <span className="font-bold text-emerald-800 underline">
                    LÀM TRÒN XUỐNG theo nấc 0.5
                  </span>{' '}
                  (VD: 6.375 → 6.0; 6.875 → 6.5).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="bg-white border border-emerald-300 rounded-2xl px-3.5 py-2 text-sm font-bold text-emerald-900"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                {permissions.canGradeWriting && (
                  <button
                    onClick={() => setModalState({ type: 'score', data: null })}
                    className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Chấm bài Task 2 mới</span>
                  </button>
                )}
              </div>
            </div>

            {/* Danh sách thẻ điểm từng học sinh */}
            <div className="grid grid-cols-1 gap-4">
              {currentClassScores.length === 0 ? (
                <div className="py-10 text-center text-slate-400 bg-emerald-50/50 rounded-2xl border border-dashed border-emerald-200">
                  Chưa có dữ liệu điểm IELTS Writing Task 2 cho mục đang chọn.
                </div>
              ) : (
                currentClassScores.map((sc) => {
                  const calc = calculateIeltsWritingOverall(sc.tr, sc.cc, sc.lr, sc.gra);
                  return (
                    <div
                      key={sc.id}
                      className="p-5 rounded-3xl bg-gradient-to-r from-white via-white to-emerald-50/70 border border-emerald-200/90 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                    >
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold">
                            {sc.studentName}
                          </span>
                          <span className="text-xs text-slate-500">
                            Chấm bởi: <b>{sc.gradedBy}</b> • Ngày: {sc.updatedAt}
                          </span>
                        </div>

                        <div className="bg-emerald-50/80 border border-emerald-200/70 rounded-2xl p-3">
                          <span className="text-[11px] font-extrabold uppercase text-emerald-700 block">
                            Đề bài IELTS Writing Task 2 (Essay Prompt):
                          </span>
                          <p className="text-sm font-semibold text-slate-800 italic mt-0.5">
                            "{sc.prompt}"
                          </p>
                        </div>

                        <p className="text-sm text-slate-700 leading-relaxed">
                          <strong className="text-emerald-800">Nhận xét chi tiết: </strong>
                          {sc.feedback}
                        </p>
                      </div>

                      {/* Khối hiển thị 4 tiêu chí & Điểm Overall làm tròn xuống */}
                      <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
                        <div className="grid grid-cols-4 gap-2 text-center">
                          {[
                            { code: 'TR', name: 'Task Response', val: sc.tr },
                            { code: 'CC', name: 'Coherence', val: sc.cc },
                            { code: 'LR', name: 'Lexical', val: sc.lr },
                            { code: 'GRA', name: 'Grammar', val: sc.gra }
                          ].map((crit) => (
                            <div
                              key={crit.code}
                              className="px-3 py-2 rounded-2xl bg-white border border-emerald-200 min-w-[64px]"
                              title={crit.name}
                            >
                              <div className="text-[11px] font-extrabold text-emerald-700">
                                {crit.code}
                              </div>
                              <div className="text-base font-black text-slate-800 mt-0.5">
                                {Number(crit.val).toFixed(1)}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Ô điểm Overall cuối cùng */}
                        <div className="px-5 py-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 text-white text-center shadow-md shadow-emerald-500/20 min-w-[130px]">
                          <div className="text-[10px] uppercase font-bold tracking-wider opacity-90">
                            OVERALL TASK 2
                          </div>
                          <div className="text-3xl font-black leading-tight">{calc.overall}</div>
                          <div className="text-[10px] opacity-90">
                            TB gốc: {calc.rawAverage} ↓
                          </div>
                        </div>

                        {permissions.canGradeWriting && (
                          <button
                            onClick={() => setModalState({ type: 'score', data: sc })}
                            className="p-2.5 rounded-2xl bg-white border border-emerald-200 hover:bg-emerald-50 text-emerald-700 transition"
                            title="Chỉnh sửa điểm & nhận xét"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* ==========================================
            MÀN HÌNH 4: NHẬT KÝ HỌC TẬP (BÁM SÁT MẪU HÌNH 2, TÔNG XANH LÁ SÁNG, KHÔNG GIÁ TIỀN)
           ========================================== */}
        {activeTab === 'logs' && (
          <div className="flex flex-col gap-4">
            {/* Thanh công cụ chọn lớp & thêm buổi học */}
            <div className="bg-white/80 backdrop-blur-md border border-white/80 rounded-3xl px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-emerald-900">Chọn lớp hiển thị:</span>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="bg-white border border-emerald-300 rounded-2xl px-3.5 py-2 text-sm font-bold text-emerald-900"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {permissions.canEditLogs && (
                <button
                  onClick={() =>
                    setModalState({
                      type: 'log',
                      data: {
                        sessionNumber: currentClassLogs.length + 1,
                        timeRange: '16:00 - 18:00',
                        dayOfWeek: 'Thứ 7',
                        dateStr: '12/12',
                        content: '',
                        homework: '',
                        attitude: '',
                        comment: '',
                        note: ''
                      }
                    })
                  }
                  className="px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm buổi nhật ký mới</span>
                </button>
              )}
            </div>

            {/* BẢNG NHẬT KÝ HỌC TẬP THIẾT KẾ GIỐNG HÌNH 2 (HEADER GRADIENT XANH LÁ SÁNG) */}
            <div className="rounded-3xl overflow-hidden shadow-md border border-emerald-200/90 bg-white/95 backdrop-blur-md">
              {/* Dải banner gradient xanh lá sáng trên cùng */}
              <div className="bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 px-6 py-4 text-white flex items-center justify-center gap-3">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-wide uppercase">
                  {currentClass?.name || 'IELTS WRITING'}
                </h2>
                <span className="opacity-70 font-light">|</span>
                <span className="text-xs sm:text-sm font-bold tracking-wider uppercase bg-white/20 px-3 py-1 rounded-full">
                  THÁNG {selectedMonth}
                </span>
              </div>

              {/* Bảng các cột chuẩn theo mẫu hình 2 (đã bỏ giá tiền ở cột STT) */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse min-w-[980px] text-sm">
                  <thead>
                    <tr className="bg-emerald-100/90 text-emerald-900 text-xs font-extrabold uppercase tracking-wider border-b border-emerald-200">
                      <th className="py-3.5 px-3 text-center border-r border-emerald-200/80 w-32">
                        STT
                      </th>
                      <th className="py-3.5 px-3 text-center border-r border-emerald-200/80 w-28">
                        NGÀY
                      </th>
                      <th className="py-3.5 px-4 text-left border-r border-emerald-200/80 w-64">
                        NỘI DUNG
                      </th>
                      <th className="py-3.5 px-4 text-left border-r border-emerald-200/80 w-56">
                        BTVN
                      </th>
                      <th className="py-3.5 px-4 text-left border-r border-emerald-200/80 w-44">
                        Ý THỨC
                      </th>
                      <th className="py-3.5 px-4 text-left border-r border-emerald-200/80 w-56">
                        NHẬN XÉT
                      </th>
                      <th className="py-3.5 px-4 text-left border-r border-emerald-200/80 w-44">
                        GHI CHÚ
                      </th>
                      <th className="py-3.5 px-3 text-center w-28">SỬA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-100">
                    {currentClassLogs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          Chưa có nhật ký buổi học nào trong tháng {selectedMonth}.
                        </td>
                      </tr>
                    ) : (
                      currentClassLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-emerald-50/40 transition-colors align-top">
                          {/* Cột STT + Giờ học (Đã bỏ giá tiền) */}
                          <td className="py-4 px-3 text-center border-r border-emerald-100">
                            <div className="font-extrabold text-emerald-700">
                              Buổi {log.sessionNumber}
                            </div>
                            <div className="text-xs text-slate-500 mt-1 font-medium">
                              {log.timeRange}
                            </div>
                          </td>

                          {/* Cột NGÀY */}
                          <td className="py-4 px-3 text-center border-r border-emerald-100">
                            <div className="font-bold text-slate-800">{log.dayOfWeek}</div>
                            <div className="text-xs text-slate-500 mt-1">{log.dateStr}</div>
                          </td>

                          {/* Cột NỘI DUNG */}
                          <td className="py-4 px-4 border-r border-emerald-100 text-slate-700 leading-relaxed">
                            {log.content || '-'}
                          </td>

                          {/* Cột BTVN */}
                          <td className="py-4 px-4 border-r border-emerald-100 text-slate-700 leading-relaxed">
                            {log.homework || '-'}
                          </td>

                          {/* Cột Ý THỨC */}
                          <td className="py-4 px-4 border-r border-emerald-100 text-slate-700 leading-relaxed">
                            {log.attitude || '-'}
                          </td>

                          {/* Cột NHẬN XÉT */}
                          <td className="py-4 px-4 border-r border-emerald-100 text-slate-700 leading-relaxed">
                            {log.comment || '-'}
                          </td>

                          {/* Cột GHI CHÚ */}
                          <td className="py-4 px-4 border-r border-emerald-100 text-slate-600 text-xs leading-relaxed">
                            {log.note || '-'}
                          </td>

                          {/* Cột SỬA (2 nút tròn giống ảnh mẫu) */}
                          <td className="py-4 px-3">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => setModalState({ type: 'viewLog', data: log })}
                                className="w-8 h-8 rounded-full border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-600 flex items-center justify-center transition"
                                title="Xem phiếu chi tiết buổi học"
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                              {permissions.canEditLogs && (
                                <button
                                  onClick={() => setModalState({ type: 'log', data: log })}
                                  className="w-8 h-8 rounded-full border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-600 flex items-center justify-center transition"
                                  title="Chỉnh sửa nhật ký buổi học"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            MÀN HÌNH 5: THỜI KHÓA BIỂU, LỊCH TRỰC NHẬT & THÔNG BÁO
           ========================================== */}
        {activeTab === 'schedule' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Cột trái: Thời khóa biểu & Phân công trực nhật / hỗ trợ lớp */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              <div className="bg-white/85 backdrop-blur-md border border-white/90 rounded-3xl p-5 shadow-sm">
                <h3 className="text-lg font-extrabold text-emerald-900 flex items-center gap-2 mb-4">
                  <Calendar className="w-5 h-5 text-emerald-600" />
                  <span>Thời khóa biểu các lớp</span>
                </h3>
                <div className="space-y-3">
                  {classes.map((cls) => (
                    <div
                      key={cls.id}
                      className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200/80"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-emerald-900 text-sm">{cls.name}</span>
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200">
                          {cls.level}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-700 mt-2">
                        🕒 Thời gian: {cls.schedule}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">📍 Địa điểm: {cls.room}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white/85 backdrop-blur-md border border-white/90 rounded-3xl p-5 shadow-sm">
                <h3 className="text-lg font-extrabold text-emerald-900 flex items-center gap-2 mb-3">
                  <ClipboardList className="w-5 h-5 text-emerald-600" />
                  <span>Lịch trực nhật & Hỗ trợ học tập</span>
                </h3>
                <div className="space-y-2.5 text-xs sm:text-sm">
                  <div className="p-3.5 rounded-2xl bg-white border border-emerald-200">
                    <div className="font-bold text-emerald-800">Thứ 3 hàng tuần: Tổ 1</div>
                    <p className="text-slate-600 mt-1">
                      Chuẩn bị bảng/máy chiếu, tổng hợp danh sách nộp bài Writing Task 2 trước giờ học.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-white border border-emerald-200">
                    <div className="font-bold text-emerald-800">Thứ 7 hàng tuần: Tổ 2</div>
                    <p className="text-slate-600 mt-1">
                      Điểm danh đầu giờ hỗ trợ Trợ giảng, tổng hợp từ vựng hay sau buổi sửa bài.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Cột phải: Bảng tin thông báo & Nhắc nhở bài tập */}
            <div className="lg:col-span-7 bg-white/85 backdrop-blur-md border border-white/90 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-emerald-100">
                <h3 className="text-lg font-extrabold text-emerald-900 flex items-center gap-2">
                  <Bell className="w-5 h-5 text-emerald-600" />
                  <span>Bảng tin Thông báo & Nhắc nhở bài tập</span>
                </h3>

                {permissions.canPostAnnouncement && (
                  <button
                    onClick={() => setModalState({ type: 'announcement', data: null })}
                    className="px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Đăng thông báo</span>
                  </button>
                )}
              </div>

              <div className="space-y-3.5">
                {announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className={`p-4 rounded-2xl border ${
                      ann.priority === 'high'
                        ? 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-extrabold text-emerald-950 text-base">{ann.title}</h4>
                      {ann.priority === 'high' && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white shrink-0">
                          Quan trọng
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 mt-2 leading-relaxed">{ann.content}</p>
                    {ann.dutyTeam && (
                      <div className="mt-2.5 px-3 py-2 rounded-xl bg-white/90 border border-emerald-200/80 text-xs text-emerald-800 font-medium">
                        📌 Phân công: {ann.dutyTeam}
                      </div>
                    )}
                    <div className="mt-3 text-[11px] text-slate-500 flex items-center justify-between">
                      <span>Đăng bởi: {ann.author}</span>
                      <span>{ann.createdAt}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ==========================================
          8. HỆ THỐNG MODAL NHẬP LIỆU & XÁC NHẬN
         ========================================== */}
      {modalState.type && (
        <ModalWrapper onClose={() => setModalState({ type: null, data: null })}>
          {modalState.type === 'class' && (
            <ClassFormModal
              initialData={modalState.data}
              onSave={handleSaveClass}
              onClose={() => setModalState({ type: null, data: null })}
            />
          )}

          {modalState.type === 'confirmDeleteClass' && (
            <div className="p-6 space-y-4">
              <h3 className="text-lg font-extrabold text-slate-800">Xác nhận xóa lớp học</h3>
              <p className="text-sm text-slate-600">
                Bạn có chắc chắn muốn xóa lớp <b>{modalState.data?.name}</b>? Thao tác này sẽ xóa lớp khỏi danh sách hiển thị.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setModalState({ type: null, data: null })}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  onClick={() => handleDeleteClass(modalState.data.id)}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold"
                >
                  Xóa lớp
                </button>
              </div>
            </div>
          )}

          {modalState.type === 'student' && (
            <StudentFormModal
              initialData={modalState.data}
              onSave={handleSaveStudent}
              onClose={() => setModalState({ type: null, data: null })}
            />
          )}

          {modalState.type === 'assistant' && (
            <AssistantFormModal
              onSave={handleSaveAssistant}
              onClose={() => setModalState({ type: null, data: null })}
            />
          )}

          {modalState.type === 'score' && (
            <WritingScoreModal
              initialData={modalState.data}
              students={students.filter((s) => s.classId === currentClass?.id)}
              onSave={handleSaveWritingScore}
              onClose={() => setModalState({ type: null, data: null })}
            />
          )}

          {modalState.type === 'log' && (
            <LearningLogModal
              initialData={modalState.data}
              onSave={handleSaveLearningLog}
              onClose={() => setModalState({ type: null, data: null })}
            />
          )}

          {modalState.type === 'viewLog' && (
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                <h3 className="text-lg font-extrabold text-emerald-900">
                  Phiếu Nhật Ký Buổi {modalState.data.sessionNumber} ({modalState.data.dayOfWeek} -{' '}
                  {modalState.data.dateStr})
                </h3>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                  {modalState.data.timeRange}
                </span>
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <span className="font-bold text-emerald-800 block">Nội dung buổi học:</span>
                  <p className="text-slate-700 mt-0.5">{modalState.data.content}</p>
                </div>
                <div>
                  <span className="font-bold text-emerald-800 block">Bài tập về nhà (BTVN):</span>
                  <p className="text-slate-700 mt-0.5">{modalState.data.homework}</p>
                </div>
                <div>
                  <span className="font-bold text-emerald-800 block">Ý thức học tập:</span>
                  <p className="text-slate-700 mt-0.5">{modalState.data.attitude}</p>
                </div>
                <div>
                  <span className="font-bold text-emerald-800 block">Nhận xét chuyên môn:</span>
                  <p className="text-slate-700 mt-0.5">{modalState.data.comment}</p>
                </div>
                <div>
                  <span className="font-bold text-emerald-800 block">Ghi chú:</span>
                  <p className="text-slate-600 mt-0.5">{modalState.data.note}</p>
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setModalState({ type: null, data: null })}
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold"
                >
                  Đóng phiếu
                </button>
              </div>
            </div>
          )}

          {modalState.type === 'announcement' && (
            <AnnouncementModal
              onSave={handleCreateAnnouncement}
              onClose={() => setModalState({ type: null, data: null })}
            />
          )}
        </ModalWrapper>
      )}
    </div>
  );
}

// ==========================================
// 9. CÁC COMPONENT MODAL CON
// ==========================================
function ModalWrapper({ children, onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-emerald-100 max-w-xl w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {children}
      </div>
    </div>
  );
}

function ClassFormModal({ initialData, onSave, onClose }) {
  const [name, setName] = useState(initialData?.name || '');
  const [level, setLevel] = useState(initialData?.level || 'Target 6.5 - 7.5');
  const [schedule, setSchedule] = useState(
    initialData?.schedule || 'Thứ 3 & Thứ 7 (16:00 - 18:00)'
  );
  const [room, setRoom] = useState(initialData?.room || 'Phòng A1');
  const [teacherName, setTeacherName] = useState(initialData?.teacherName || 'Thầy Minh Quân');
  const [description, setDescription] = useState(initialData?.description || '');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      id: initialData?.id,
      name: name.trim(),
      level,
      schedule,
      room,
      teacherName,
      description
    });
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
        <h3 className="text-lg font-extrabold text-emerald-900">
          {initialData ? 'Chỉnh sửa thông tin lớp' : 'Tạo lớp học IELTS Writing mới'}
        </h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="space-y-3 text-sm">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Tên lớp học *</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: IELTS WRITING K15"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Mục tiêu đầu ra</label>
            <input
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Giáo viên phụ trách</label>
            <input
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Lịch học</label>
            <input
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Phòng học</label>
            <input
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Mô tả khóa học</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
        >
          Lưu lớp học
        </button>
      </div>
    </form>
  );
}

function StudentFormModal({ initialData, onSave, onClose }) {
  const [fullName, setFullName] = useState(initialData?.fullName || '');
  const [school, setSchool] = useState(initialData?.school || '');
  const [dob, setDob] = useState(initialData?.dob || '');
  const [startDate, setStartDate] = useState(initialData?.startDate || '05/12/2026');
  const [phone, setPhone] = useState(initialData?.phone || '');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    onSave({
      id: initialData?.id,
      fullName: fullName.trim(),
      school,
      dob,
      startDate,
      phone
    });
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
        <h3 className="text-lg font-extrabold text-emerald-900">
          {initialData ? 'Cập nhật hồ sơ học sinh' : 'Thêm học sinh vào lớp'}
        </h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="space-y-3 text-sm">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Họ và tên *</label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nguyễn Văn A"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Trường học</label>
            <input
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              placeholder="THPT Chuyên..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Số điện thoại</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0901234567"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Ngày sinh</label>
            <input
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              placeholder="10/12/2008"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Ngày bắt đầu học</label>
            <input
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              placeholder="05/12/2026"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
            />
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
        >
          Lưu học sinh
        </button>
      </div>
    </form>
  );
}

function AssistantFormModal({ onSave, onClose }) {
  const [fullName, setFullName] = useState('');
  const [ieltsScore, setIeltsScore] = useState('8.0 (Writing 7.5)');
  const [phone, setPhone] = useState('');
  const [duty, setDuty] = useState('Chấm bài IELTS Writing Task 2 & Điểm danh');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    onSave({ fullName: fullName.trim(), ieltsScore, phone, duty });
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
        <h3 className="text-lg font-extrabold text-emerald-900">Phân công Trợ giảng lớp học</h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="space-y-3 text-sm">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Họ và tên Trợ giảng *</label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nguyễn Minh Anh (TA)"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Trình độ IELTS</label>
            <input
              value={ieltsScore}
              onChange={(e) => setIeltsScore(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Số điện thoại</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Nhiệm vụ phụ trách</label>
          <input
            value={duty}
            onChange={(e) => setDuty(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold"
        >
          Xác nhận
        </button>
      </div>
    </form>
  );
}

function WritingScoreModal({ initialData, students, onSave, onClose }) {
  const [studentId, setStudentId] = useState(
    initialData?.studentId || (students[0]?.id ?? '')
  );
  const [prompt, setPrompt] = useState(
    initialData?.prompt ||
      'Some people think that university education should be free for everyone. To what extent do you agree or disagree?'
  );
  const [tr, setTr] = useState(initialData?.tr?.toFixed(1) || '6.5');
  const [cc, setCc] = useState(initialData?.cc?.toFixed(1) || '6.5');
  const [lr, setLr] = useState(initialData?.lr?.toFixed(1) || '6.0');
  const [gra, setGra] = useState(initialData?.gra?.toFixed(1) || '6.5');
  const [feedback, setFeedback] = useState(initialData?.feedback || '');

  // Tính trực tiếp điểm Overall làm tròn xuống ngay khi người chấm chọn 4 tiêu chí
  const preview = calculateIeltsWritingOverall(tr, cc, lr, gra);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      id: initialData?.id,
      studentId,
      studentName: initialData?.studentName,
      prompt,
      tr,
      cc,
      lr,
      gra,
      feedback
    });
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
        <h3 className="text-lg font-extrabold text-emerald-900">
          Chấm điểm IELTS Writing Task 2
        </h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="space-y-3 text-sm">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Học viên được chấm *</label>
          <select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 font-semibold"
          >
            {students.map((st) => (
              <option key={st.id} value={st.id}>
                {st.fullName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="font-bold text-slate-700 block mb-1">
            Đề bài Writing Task 2 (Essay Prompt)
          </label>
          <textarea
            rows={2}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
          />
        </div>

        {/* 4 Tiêu chí chấm điểm IELTS Writing Task 2 */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'TR (Task Response)', val: tr, setter: setTr },
            { label: 'CC (Coherence)', val: cc, setter: setCc },
            { label: 'LR (Lexical)', val: lr, setter: setLr },
            { label: 'GRA (Grammar)', val: gra, setter: setGra }
          ].map((item) => (
            <div key={item.label} className="bg-emerald-50/70 p-2.5 rounded-2xl border border-emerald-200">
              <label className="text-[11px] font-extrabold text-emerald-800 block mb-1">
                {item.label}
              </label>
              <select
                value={item.val}
                onChange={(e) => item.setter(e.target.value)}
                className="w-full bg-white border border-emerald-300 rounded-xl px-2 py-1.5 font-extrabold text-center text-slate-800"
              >
                {BAND_SCORES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        {/* Hộp hiển thị công thức làm tròn xuống trực quan */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-600 text-white flex items-center justify-between">
          <div>
            <div className="text-xs font-bold uppercase opacity-90">
              Điểm Overall Task 2 (Làm tròn xuống)
            </div>
            <div className="text-xs opacity-90 mt-0.5">
              ({tr} + {cc} + {lr} + {gra}) / 4 = <b>{preview.rawAverage}</b> → Làm tròn xuống:{' '}
              <b>{preview.overall}</b>
            </div>
          </div>
          <div className="text-3xl font-black px-3 py-1 bg-white/20 rounded-xl">
            {preview.overall}
          </div>
        </div>

        <div>
          <label className="font-bold text-slate-700 block mb-1">
            Nhận xét chi tiết & Hướng cải thiện bài viết
          </label>
          <textarea
            rows={3}
            required
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Nhận xét về cách lập luận (TR), liên kết đoạn (CC), từ vựng học thuật (LR) và lỗi ngữ pháp (GRA)..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-emerald-400 outline-none"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
        >
          Lưu bảng điểm
        </button>
      </div>
    </form>
  );
}

function LearningLogModal({ initialData, onSave, onClose }) {
  const [sessionNumber, setSessionNumber] = useState(initialData?.sessionNumber || 1);
  const [timeRange, setTimeRange] = useState(initialData?.timeRange || '16:00 - 18:00');
  const [dayOfWeek, setDayOfWeek] = useState(initialData?.dayOfWeek || 'Thứ 7');
  const [dateStr, setDateStr] = useState(initialData?.dateStr || '05/12');
  const [content, setContent] = useState(initialData?.content || '');
  const [homework, setHomework] = useState(initialData?.homework || '');
  const [attitude, setAttitude] = useState(initialData?.attitude || '');
  const [comment, setComment] = useState(initialData?.comment || '');
  const [note, setNote] = useState(initialData?.note || '');

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      id: initialData?.id,
      sessionNumber,
      timeRange,
      dayOfWeek,
      dateStr,
      content,
      homework,
      attitude,
      comment,
      note
    });
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
      <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
        <h3 className="text-lg font-extrabold text-emerald-900">
          {initialData?.id ? 'Chỉnh sửa Nhật ký buổi học' : 'Thêm Nhật ký buổi học mới'}
        </h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Buổi số</label>
          <input
            type="number"
            min={1}
            value={sessionNumber}
            onChange={(e) => setSessionNumber(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Khung giờ</label>
          <input
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Thứ</label>
          <input
            value={dayOfWeek}
            onChange={(e) => setDayOfWeek(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Ngày/Tháng</label>
          <input
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200"
          />
        </div>
      </div>

      <div className="space-y-2.5 text-sm">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Nội dung buổi học</label>
          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Bài tập về nhà (BTVN)</label>
          <textarea
            rows={2}
            value={homework}
            onChange={(e) => setHomework(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Ý thức học tập</label>
            <input
              value={attitude}
              onChange={(e) => setAttitude(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Ghi chú thêm</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Nhận xét chuyên môn</label>
          <textarea
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
        >
          Lưu nhật ký
        </button>
      </div>
    </form>
  );
}

function AnnouncementModal({ onSave, onClose }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [dutyTeam, setDutyTeam] = useState('');
  const [priority, setPriority] = useState('normal');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onSave({ title: title.trim(), content: content.trim(), dutyTeam, priority });
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
        <h3 className="text-lg font-extrabold text-emerald-900">Đăng thông báo & Nhắc nhở lớp</h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="space-y-3 text-sm">
        <div>
          <label className="font-bold text-slate-700 block mb-1">Tiêu đề thông báo *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nhắc nộp bài Writing Task 2..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">Nội dung chi tiết *</label>
          <textarea
            rows={3}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div>
          <label className="font-bold text-slate-700 block mb-1">
            Phân công tổ trực nhật / hỗ trợ (nếu có)
          </label>
          <input
            value={dutyTeam}
            onChange={(e) => setDutyTeam(e.target.value)}
            placeholder="Ví dụ: Tổ 1 tổng hợp từ vựng..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            id="prioCheck"
            type="checkbox"
            checked={priority === 'high'}
            onChange={(e) => setPriority(e.target.checked ? 'high' : 'normal')}
            className="w-4 h-4 accent-emerald-600"
          />
          <label htmlFor="prioCheck" className="font-semibold text-slate-700">
            Đánh dấu thông báo quan trọng
          </label>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold"
        >
          Đăng thông báo
        </button>
      </div>
    </form>
  );
}