import { useContext, useState } from "react";
import type { Dispatch, SetStateAction } from "react";

import { RestoreContext } from "../program-context";

/**
 * What is typed and saved over an answer read (`useLoad`'s `data`); null while nothing is. A new answer
 * starts over from itself, unless something typed is not saved yet: that stays, over what it was typed
 * on, so its save meets a value written elsewhere meanwhile as a version conflict (8.34). Another file
 * in place of this one (a restore) drops it.
 */
const useEditOver = <Edit extends { readonly answer: unknown }>(
  answer: Edit["answer"],
  isUnsaved: (edit: Edit) => boolean
): readonly [Edit | null, Dispatch<SetStateAction<Edit | null>>] => {
  const { file } = useContext(RestoreContext);
  const [over, setOver] = useState(file);
  const [own, setOwn] = useState<Edit | null>(null);
  if (over !== file) {
    setOver(file);
    setOwn(null);
    return [null, setOwn];
  }
  if (own === null || own.answer === answer) return [own, setOwn];
  if (!isUnsaved(own)) return [null, setOwn];
  const kept = { ...own, answer };
  setOwn(kept);
  return [kept, setOwn];
};

export { useEditOver };
