import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import LessonViewer from './components/LessonViewer';
import DropZone from './components/DropZone';
import ProgressDrawer from './components/ProgressDrawer';

const getLessons = (course) => course?.modules?.flatMap((module) => module.lessons) ?? [];

const extractSharedEssayContext = (questions, existingContext) => {
  const marker = '**Pertanyaan:**';
  if (existingContext || questions.length < 2) {
    return { context: existingContext, questions };
  }

  const splitQuestions = questions.map((item) => {
    const text = item.question ?? '';
    const markerIndex = text.indexOf(marker);
    return markerIndex < 0
      ? null
      : { context: text.slice(0, markerIndex).trim(), question: text.slice(markerIndex + marker.length).trim() };
  });
  const sharedContext = splitQuestions[0]?.context;
  const hasSameContext = sharedContext
    && splitQuestions.every((item) => item?.context === sharedContext);

  return hasSameContext
    ? {
        context: sharedContext,
        questions: questions.map((item, index) => ({
          ...item,
          question: splitQuestions[index].question,
        })),
      }
    : { context: existingContext, questions };
};

const normalizeLesson = (lesson) => {
  const normalizedType = {
    markdown: 'lesson',
    quiz: 'abcd_challenge',
    assignment: 'essay_challenge',
    essai_challenge: 'essay_challenge',
  }[lesson.type] ?? lesson.type;

  if (normalizedType !== 'essay_challenge') {
    return { ...lesson, type: normalizedType };
  }

  const legacyAssignment = lesson.assignment;
  let questions = lesson.questions
    ?? legacyAssignment?.questions
    ?? (legacyAssignment?.instructions
      ? [{
          question: legacyAssignment.instructions,
          answer: legacyAssignment.answer ?? lesson.answer,
        }]
      : []);
  let context = lesson.context;
  ({ context, questions } = extractSharedEssayContext(questions, context));
  if (context) {
    questions = questions.map((item) => {
      const prompt = item.question ?? '';
      if (!prompt.startsWith(context)) return item;
      const remainder = prompt.slice(context.length).replace(/^\s*(?:\*\*Pertanyaan:\*\*\s*)?/, '');
      return { ...item, question: remainder };
    });
  }
  const { assignment, ...lessonFields } = lesson;
  return { ...lessonFields, type: normalizedType, context, questions };
};

const normalizeEssayLearnerState = (learnerState = {}) => {
  const { assignmentResponse, assignmentSubmitted, questionResponses, ...otherState } = learnerState;
  const normalizedResponses = Object.fromEntries(
    Object.entries(questionResponses ?? {}).map(([index, response]) => {
      const { submitted, ...otherResponse } = response ?? {};
      return [index, {
        ...otherResponse,
        answerShown: response?.answerShown === true || submitted === true,
      }];
    }),
  );

  if (assignmentResponse !== undefined) {
    normalizedResponses[0] = {
      ...normalizedResponses[0],
      response: assignmentResponse,
      answerShown: assignmentSubmitted === true,
    };
  }

  return { ...otherState, questionResponses: normalizedResponses };
};

const prepareCourse = (courseData, legacyCompletedLessons = []) => {
  const legacyCompleted = new Set(legacyCompletedLessons);
  const lessons = getLessons(courseData).map(normalizeLesson);
  const firstLessonId = lessons[0]?.id ?? null;
  const validLastActiveLessonId = lessons.some(
    (lesson) => lesson.id === courseData.lastActiveLessonId,
  )
    ? courseData.lastActiveLessonId
    : firstLessonId;

  return {
    ...courseData,
    lastActiveLessonId: validLastActiveLessonId,
    modules: (courseData.modules ?? []).map((module) => ({
      ...module,
      lessons: module.lessons.map((rawLesson) => {
        const lesson = normalizeLesson(rawLesson);
        const learnerState = lesson.learnerState ?? {};
        return {
          ...lesson,
          completed: lesson.completed === true || legacyCompleted.has(lesson.id),
          learnerState: lesson.type === 'essay_challenge'
            ? normalizeEssayLearnerState(learnerState)
            : learnerState,
        };
      }),
    })),
  };
};

export default function App() {
  const [course, setCourse] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState(null);
  const [originalFileName, setOriginalFileName] = useState(null);

  const persistCourse = (updatedCourse) => {
    localStorage.setItem('lms_course_data', JSON.stringify(updatedCourse));
  };

  // Load course & progress from local storage on startup
  useEffect(() => {
    const savedCourse = localStorage.getItem('lms_course_data');
    const savedProgress = localStorage.getItem('lms_progress');

    if (savedCourse) {
      const parsed = JSON.parse(savedCourse);
      const migratedCourse = prepareCourse(parsed, savedProgress ? JSON.parse(savedProgress) : []);
      setCourse(migratedCourse);
      setActiveLessonId(migratedCourse.lastActiveLessonId);
      persistCourse(migratedCourse);
      localStorage.removeItem('lms_progress');
      setOriginalFileName(localStorage.getItem('lms_course_file_name'));
    }
  }, []);

  const handleJsonUpload = (jsonData, fileName) => {
    const uploadedCourse = prepareCourse(jsonData);
    setCourse(uploadedCourse);
    setActiveLessonId(uploadedCourse.lastActiveLessonId);
    setOriginalFileName(fileName);
    persistCourse(uploadedCourse);
    localStorage.setItem('lms_course_file_name', fileName);
    localStorage.removeItem('lms_progress');
  };

  const resetCourse = () => {
    localStorage.removeItem('lms_course_data');
    localStorage.removeItem('lms_progress');
    localStorage.removeItem('lms_course_file_name');
    setCourse(null);
    setActiveLessonId(null);
    setOriginalFileName(null);
  };

  const restartCourse = () => {
    if (!course) return;
    const firstLessonId = getLessons(course)[0]?.id ?? null;
    const restartedCourse = {
      ...course,
      lastActiveLessonId: firstLessonId,
      modules: course.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => {
          const { learnerState, ...courseLesson } = lesson;
          return { ...courseLesson, completed: false };
        }),
      })),
    };
    setCourse(restartedCourse);
    setActiveLessonId(firstLessonId);
    persistCourse(restartedCourse);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const updateLearnerState = (lessonId, learnerState) => {
    const updatedCourse = {
      ...course,
      modules: course.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => (
          lesson.id === lessonId ? { ...lesson, learnerState } : lesson
        )),
      })),
    };
    setCourse(updatedCourse);
    persistCourse(updatedCourse);
  };

  const toggleLessonComplete = (lessonId) => {
    const updatedCourse = {
      ...course,
      modules: course.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => (
          lesson.id === lessonId
            ? { ...lesson, completed: !lesson.completed }
            : lesson
        )),
      })),
    };

    setCourse(updatedCourse);
    persistCourse(updatedCourse);
  };

  const completeLessonAndOpenNext = (lessonId, nextLessonId) => {
    const updatedCourse = {
      ...course,
      lastActiveLessonId: nextLessonId,
      modules: course.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => (
          lesson.id === lessonId
            ? { ...lesson, completed: true }
            : lesson
        )),
      })),
    };

    setActiveLessonId(nextLessonId);
    setCourse(updatedCourse);
    persistCourse(updatedCourse);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const completeLesson = (lessonId) => {
    const updatedCourse = {
      ...course,
      modules: course.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => (
          lesson.id === lessonId ? { ...lesson, completed: true } : lesson
        )),
      })),
    };

    setCourse(updatedCourse);
    persistCourse(updatedCourse);
  };

  const openLesson = (lessonId, scrollToLessonStart = false) => {
    const updatedCourse = { ...course, lastActiveLessonId: lessonId };
    setActiveLessonId(lessonId);
    setCourse(updatedCourse);
    persistCourse(updatedCourse);

    if (scrollToLessonStart) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const saveProgress = () => {
    const baseName = (originalFileName || course.title || 'course').replace(/\.json$/i, '');
    const now = new Date();
    const date = [
      String(now.getDate()).padStart(2, '0'),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getFullYear()).slice(-2),
    ].join('-');
    const file = new Blob([JSON.stringify(course, null, 2)], { type: 'application/json' });
    const downloadUrl = URL.createObjectURL(file);
    const link = document.createElement('a');

    link.href = downloadUrl;
    link.download = `${baseName} - update ${date}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(downloadUrl);
  };

  const lessons = getLessons(course);
  const activeLessonIndex = lessons.findIndex((lesson) => lesson.id === activeLessonId);
  const activeLesson = lessons[activeLessonIndex];
  const previousLesson = activeLessonIndex > 0 ? lessons[activeLessonIndex - 1] : null;
  const nextLesson = activeLessonIndex >= 0 && activeLessonIndex < lessons.length - 1
    ? lessons[activeLessonIndex + 1]
    : null;
  const completedLessons = lessons
    .filter((lesson) => lesson.completed)
    .map((lesson) => lesson.id);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans">
      <Navbar
        courseTitle={course?.title}
        resetCourse={resetCourse}
        restartCourse={restartCourse}
        saveProgress={saveProgress}
      />

      {!course ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <DropZone onFileLoaded={handleJsonUpload} />
        </main>
      ) : (
        <div className="flex-1 flex max-w-7xl w-full mx-auto shadow-sm border-x border-slate-200 bg-white">
          <Sidebar 
            modules={course.modules} 
            activeLessonId={activeLessonId} 
            setActiveLessonId={(lessonId) => openLesson(lessonId, true)}
            completedLessons={completedLessons}
          />
          <main className="min-w-0 flex-1 p-8 lg:p-12">
            <LessonViewer 
              lesson={activeLesson} 
              learnerState={activeLesson?.learnerState ?? {}}
              onLearnerStateChange={(state) => updateLearnerState(activeLessonId, state)}
              isCompleted={completedLessons.includes(activeLessonId)}
              onToggleComplete={() => toggleLessonComplete(activeLessonId)}
              hasPreviousLesson={Boolean(previousLesson)}
              hasNextLesson={Boolean(nextLesson)}
              onPreviousLesson={() => previousLesson && openLesson(previousLesson.id, true)}
              onNextLesson={() => nextLesson && completeLessonAndOpenNext(activeLessonId, nextLesson.id)}
              onFinishCourse={() => completeLesson(activeLessonId)}
            />
          </main>
          <ProgressDrawer modules={course.modules} />
        </div>
      )}
    </div>
  );
}
