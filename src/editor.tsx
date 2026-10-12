import { useLayoutEffect, useRef } from 'react';
import { ChangeSet, Compartment, EditorState } from '@codemirror/state';
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { getOriginalDoc, goToNextChunk, goToPreviousChunk, originalDocChangeEffect, unifiedMergeView } from '@codemirror/merge';

const highlighting = HighlightStyle.define([
  { tag: tags.string, color: '#b8d99a' }, { tag: tags.keyword, color: '#c7b6e8' },
  { tag: tags.number, color: '#e4c58c' }, { tag: tags.comment, color: '#a6abb2' },
]);

export function CodeEditor({ value, label, onChange, onSave, disabled = false, original }: {
  value: string; label: string; onChange: (code: string) => void; onSave?: () => void; disabled?: boolean; original?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const callbacks = useRef({ onChange, onSave });
  const editable = useRef(new Compartment());
  const replacing = useRef(false);
  useLayoutEffect(() => { callbacks.current = { onChange, onSave }; });
  useLayoutEffect(() => {
    const editor = new EditorView({ parent: host.current!, state: EditorState.create({ doc: value, extensions: [
      lineNumbers(), history(), drawSelection(), highlightActiveLine(), highlightActiveLineGutter(), javascript(), syntaxHighlighting(highlighting), EditorView.lineWrapping,
      editable.current.of([EditorView.editable.of(!disabled), EditorState.readOnly.of(disabled), EditorView.contentAttributes.of({ 'aria-readonly': String(disabled) })]),
      ...(original !== undefined ? [unifiedMergeView({ original, mergeControls: false, gutter: true })] : []),
      EditorView.contentAttributes.of({ 'aria-label': label, role: 'textbox', 'aria-multiline': 'true', spellcheck: 'false' }),
      keymap.of([{ key: 'Mod-s', run: () => { callbacks.current.onSave?.(); return true; } }, { key: 'Mod-Alt-n', run: goToNextChunk }, { key: 'Mod-Alt-p', run: goToPreviousChunk }, ...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of(update => { if (update.docChanged && !replacing.current) callbacks.current.onChange(update.state.doc.toString()); }),
      EditorView.theme({ '&': { height: '100%', color: 'var(--text)', backgroundColor: 'var(--editor)' }, '.cm-scroller': { overflow: 'auto', fontFamily: 'ui-monospace, SFMono-Regular, monospace', fontSize: '14px', lineHeight: '1.8' }, '.cm-content': { padding: '16px 0', caretColor: 'var(--accent)' }, '.cm-gutters': { backgroundColor: 'var(--editor)', color: 'var(--muted)', border: 'none', paddingRight: '12px' }, '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--surface-raised)' }, '&.cm-focused': { outline: 'none' }, '.cm-cursor': { borderLeftColor: 'var(--accent)' }, '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--selection)' } }, { dark: true }),
    ] }) });
    view.current = editor;
    return () => { editor.destroy(); view.current = null; };
    // Mount one independent editor per label; controlled updates below preserve focus and undo.
  }, [label]);
  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor) return;
    replacing.current = true;
    try {
      const code = editor.state.doc.toString();
      editor.dispatch({ ...(code !== value ? { changes: { from: 0, to: code.length, insert: value } } : {}), effects: editable.current.reconfigure([EditorView.editable.of(!disabled), EditorState.readOnly.of(disabled), EditorView.contentAttributes.of({ 'aria-readonly': String(disabled) })]) });
    } finally { replacing.current = false; }
  }, [value, disabled]);
  useLayoutEffect(() => {
    const editor = view.current; if (!editor || original === undefined) return;
    const previous = getOriginalDoc(editor.state);
    if (previous.toString() !== original) editor.dispatch({ effects: originalDocChangeEffect(editor.state, ChangeSet.of({ from: 0, to: previous.length, insert: original }, previous.length)) });
  }, [original]);
  return <div className="code-editor" ref={host} />;
}
