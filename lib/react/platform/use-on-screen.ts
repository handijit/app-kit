import { useCallback, useEffect, useRef } from "react";

/**
 * Whether the component is still on screen, asked after a wait (8.8): whoever opened another page
 * before a save was written stays where they went, and a refusal is said in a notice.
 */
const useOnScreen = (): (() => boolean) => {
  const isOn = useRef(false);
  useEffect(() => {
    isOn.current = true;
    return () => {
      isOn.current = false;
    };
  }, []);
  return useCallback(() => isOn.current, []);
};

export { useOnScreen };
