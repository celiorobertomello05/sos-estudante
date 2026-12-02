import { useEffect, useRef } from "react";

/**
 * Carrega dados ao abrir a tela (e de novo quando `key` muda) e entrega o
 * resultado a `onLoaded`, ignorando respostas que chegam depois de a tela
 * fechar. As funções ficam em ref: recriá-las a cada render não dispara nova carga.
 */
export function useLoadOnce<T>(load: () => Promise<T>, onLoaded: (value: T) => void, key?: unknown) {
  const callbacks = useRef({ load, onLoaded });
  useEffect(() => {
    callbacks.current = { load, onLoaded };
  });

  useEffect(() => {
    let active = true;
    callbacks.current.load().then((value) => {
      if (active) callbacks.current.onLoaded(value);
    });
    return () => {
      active = false;
    };
  }, [key]);
}
