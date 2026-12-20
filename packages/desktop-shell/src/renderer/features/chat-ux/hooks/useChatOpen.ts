import { useCallback, useState } from 'react';
import { BENTO_CHAT_ENABLED } from './chatFlags';

/** Abre e fecha o chat e avisa quem está de fora (`onOpenChange`). */
export function useChatOpen(onOpenChange: ((open: boolean) => void) | undefined) {
  const [open, setOpen] = useState(false);

  const openChat = useCallback(() => {
    if (!BENTO_CHAT_ENABLED) {
      return;
    }
    setOpen(true);
    onOpenChange?.(true);
  }, [onOpenChange]);

  const closeChat = useCallback(() => {
    setOpen(false);
    onOpenChange?.(false);
  }, [onOpenChange]);

  /** Abre mesmo com o chat desligado por bandeira: usado por quem já tem um prompt para enviar. */
  const forceOpen = useCallback(() => {
    setOpen(true);
    onOpenChange?.(true);
  }, [onOpenChange]);

  return { open, openChat, closeChat, forceOpen };
}
