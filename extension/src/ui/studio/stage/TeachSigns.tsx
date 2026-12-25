/** The user shows signs in their own way, one after the other. They are kept on this computer and count from then on. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GestureInfo } from '../../../core/gestures/catalog.ts';
import { shipped } from '../../../core/gestures/classify.ts';
import { Taught, type TaughtSign } from '../../../core/gestures/taught.ts';
import { loadTaught, onStoreChange, saveTaught } from '../../../shared/store.ts';
import { Button, Progress } from '../../components/controls.tsx';
import { Confirm } from '../../components/dialogs.tsx';
import { toast, toastError } from '../../components/toast.tsx';
import { gestureOf } from '../../lib/describe.ts';
import { PoseDrawing } from './PoseDrawing.tsx';
import { Teaching, withSign, type Lesson, type Part } from './teach.ts';
import type { Stage } from './useStage.ts';

const STEP_MS = 80;

interface Course {
  gestures: readonly GestureInfo[];
  at: number;
  teaching: Teaching;
  /** Those that worked so far. */
  learned: readonly GestureInfo[];
}

const lessonFor = (gesture: GestureInfo) => new Teaching(gesture, performance.now(), (sign) => {
  const learned = shipped();
  return learned ? Taught.again(sign, learned) : 0;
});

/** `onDone` gets what was taught, so that it can be tried at once. */
export function useTeachSigns(stage: Stage, onDone: (gestures: readonly GestureInfo[]) => void) {
  const [course, setCourse] = useState<Course | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [taught, setTaught] = useState<readonly TaughtSign[]>([]);
  const { watch, engine } = stage;

  useEffect(() => {
    const read = () => void loadTaught().then(setTaught);
    read();
    return onStoreChange((key) => key === 'taught' && read());
  }, []);

  useEffect(() => {
    if (!course || !engine) return;
    const { teaching, gestures, at } = course;
    let over = false;
    // The meme of the sign before is in the way.
    engine.clear();
    const unwatch = watch((look) => teaching.look(look, performance.now()));
    const timer = setInterval(() => {
      const now = teaching.step(performance.now());
      setLesson(now);
      if (now.name === 'showing') return;
      clearInterval(timer);
      if (now.name === 'failed') return;
      void loadTaught().then((signs) => saveTaught(withSign(signs, now.sign))).then(() => {
        // Stopped while it was being saved.
        if (!over) goOn({ ...course, learned: [...course.learned, gestures[at]!] });
      }).catch((error: unknown) => {
        toastError(error);
        if (!over) setLesson({ name: 'failed', why: 'It could not be saved.' });
      });
    }, STEP_MS);
    return () => {
      over = true;
      clearInterval(timer);
      unwatch();
    };
  }, [course, engine, watch]);

  // The camera went off in the middle.
  useEffect(() => {
    if (!engine) stop();
  }, [engine]);

  function begin(gestures: readonly GestureInfo[]) {
    if (gestures[0]) setCourse({ gestures, at: 0, teaching: lessonFor(gestures[0]), learned: [] });
  }

  /** To the next one, or to trying out what was learned. */
  function goOn(from: Course) {
    const next = from.gestures[from.at + 1];
    if (next) return setCourse({ ...from, at: from.at + 1, teaching: lessonFor(next) });
    stop();
    if (!from.learned.length) return;
    toast('Learned. Now try it');
    onDone(from.learned);
  }

  function stop() {
    setCourse(null);
    setLesson(null);
  }

  return {
    course,
    lesson,
    taught,
    begin,
    again: () => course && setCourse({ ...course, teaching: lessonFor(course.gestures[course.at]!) }),
    skip: () => course && goOn(course),
    stop,
    forget: () => void saveTaught([]).then(() => toast('Forgotten')).catch(toastError),
  };
}
export type TeachSigns = ReturnType<typeof useTeachSigns>;

const SAYS: Record<Part, (gesture: GestureInfo) => string> = {
  rest: () => 'Sit still, hands down. Your turn comes next.',
  pose: ({ label }) => `Now show me your ${label.toLowerCase()}.`,
  hold: ({ id }) => (id === 'clap' ? 'Keep clapping.' : 'Hold it like that.'),
};

/** In the place of the check, and it looks like it. */
export function TeachPanel({ teach, mirror }: { teach: TeachSigns; mirror: boolean }) {
  const { course, lesson } = teach;
  const box = useRef<HTMLElement>(null);
  const failed = lesson?.name === 'failed';
  // The button just pressed is gone in the next step, and the keyboard would start at the top of the page.
  useEffect(() => {
    if (course) [...(box.current?.querySelectorAll('button') ?? [])].at(-1)?.focus({ preventScroll: true });
  }, [course, failed, lesson !== null]);
  if (!course || !lesson) return null;
  const gesture = course.gestures[course.at]!;
  return (
    <section class="stage-side check" ref={box} aria-label="Teach a gesture">
      <header>
        <h2 class="os-zwischentitel">{gesture.label}</h2>
        <span class="os-notiz os-zahl">
          {course.at + 1} of {course.gestures.length}
        </span>
      </header>
      <div class="check-pose">
        <PoseDrawing gesture={gesture.id} mirror={mirror} />
      </div>
      <Progress value={lesson.name === 'showing' ? lesson.left : 0} label="Time left" />
      <div class="check-words">
        <p role={failed ? 'alert' : 'status'}>{lesson.name === 'showing' ? SAYS[lesson.part](gesture) : lesson.name === 'failed' ? lesson.why : 'Learned.'}</p>
      </div>
      <div class="actions">
        <Button look="quiet" onClick={teach.stop}>
          Stop
        </Button>
        <Button onClick={teach.skip}>Skip</Button>
        {failed && <Button onClick={teach.again}>Try again</Button>}
      </div>
    </section>
  );
}

/** Below the camera, once something was taught. */
export function TaughtNote({ teach }: { teach: TeachSigns }) {
  const [asking, setAsking] = useState(false);
  if (!teach.taught.length) return null;
  return (
    <div>
      <Button icon="trash" onClick={() => setAsking(true)}>
        Forget my way
      </Button>
      <p class="os-notiz">You showed me: {teach.taught.map((one) => gestureOf(one.gesture)!.label).join(', ')}.</p>
      {asking && (
        <Confirm
          question={{ title: 'Forget your way?', text: 'The gestures you taught are deleted. The normal ones stay.', confirm: 'Forget', onConfirm: teach.forget }}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  );
}
