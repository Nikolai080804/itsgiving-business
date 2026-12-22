/** Short messages at the bottom, also read out. One at a time. */
import { useEffect, useState } from 'preact/hooks';
import { Icon } from './Icon.tsx';

interface Message {
  text: string;
  bad: boolean;
}
let show: (message: Message) => void = () => {};

export const toast = (text: string): void => show({ text, bad: false });
export const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
export const toastError = (error: unknown): void => show({ text: reasonOf(error), bad: true });

const STAY_MS = 4000;

export function Toasts() {
  const [message, setMessage] = useState<Message | null>(null);
  useEffect(() => {
    show = setMessage;
    return () => {
      show = () => {};
    };
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), message.bad ? STAY_MS * 2 : STAY_MS);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <div class="toasts" role="status" aria-live="polite">
      {message && (
        <p class="os-toast" data-bad={message.bad}>
          <Icon name={message.bad ? 'close' : 'check'} size={18} />
          {message.text}
        </p>
      )}
    </div>
  );
}
