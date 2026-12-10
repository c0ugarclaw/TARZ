import { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  ArrowUp,
  Square,
  Cpu,
  FileText,
  Trash2,
  Copy,
  Check,
  Plus,
  MessageSquare,
  Settings,
  Sun,
  Moon,
  ChevronDown,
  PanelLeft,
  PanelRight,
  X,
  Sliders,
  Upload,
  Bookmark,
  Sparkles,
  BookOpen,
  Loader2,
  Download,
  Volume2,
  VolumeX,
  FolderPlus,
  Folder,
  ClipboardCheck,
  CheckSquare,
  RotateCcw,
  Award,
  Globe,
  Image as ImageIcon,
  ZoomIn,
} from 'lucide-react';
import { sfx } from './sound';
import MatrixLoader from './MatrixLoader';

const BASE_MODEL_ID = 'qwen2.5:3b';

const NOTEBOOK_WELCOME_MSG = {
  role: 'assistant',
  content:
    '### NOTEBOOK CONTEXT READY\n- **Isolated Workspace:** Upload PDFs into this notebook and ask exam questions below.\n- **Visual Page Previews:** Cited PDF pages automatically render as zoomable diagrams/page images below each answer.\n- **Web Expansion:** Toggle **WEB** in the prompt bar or hit **WEB EXPAND** on any answer to pull live web context.\n- **Exam Simulator:** Switch to **EXAM QUIZ** in the workspace bar to test yourself with graded MCQs.',
  sources: [],
  pageRefs: [],
};

const NOTEBOOK_PROMPTS = [
  'Summarize the core concepts in bullet points',
  'Create a clean formula & definition sheet',
  'Highlight the highest-yield exam topics with page numbers',
];

const DEFAULT_MODELS = [
  {
    id: 'qwen2.5:3b',
    name: 'Qwen 2.5 (3B)',
    tag: 'FAST',
    size: '1.9 GB',
    description: 'Fast, balanced local model ideal for rapid study Q&A and MCQs.',
    installed: true,
    is_base: true,
  },
  {
    id: 'llama3.2:3b',
    name: 'Llama 3.2 (3B)',
    tag: 'COMPACT',
    size: '2.0 GB',
    description: "Meta's lightweight instruction model for crisp summaries.",
    installed: false,
  },
  {
    id: 'qwen2.5:7b',
    name: 'Qwen 2.5 (7B)',
    tag: 'PRO',
    size: '4.7 GB',
    description: 'Higher reasoning accuracy for complex math, science, and formulas.',
    installed: false,
  },
  {
    id: 'deepseek-r1:7b',
    name: 'DeepSeek-R1 (7B)',
    tag: 'REASONING',
    size: '4.7 GB',
    description: 'Step-by-step chain-of-thought reasoning for tough exam problems.',
    installed: false,
  },
];

const KATEX_OPTIONS = {
  strict: false,
  throwOnError: false,
  errorColor: '#34d399',
};

const formatMath = (text) => {
  let cleaned = (text || '')
    .replace(/`([^`\n]*(?:\$|\\(?:[a-zA-Z]+|\(|\[))[^`\n]*)`/g, '$1')
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, eq) => `\n\n$$${eq.trim()}$$\n\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, eq) => `$${eq.trim()}$`)
    .replace(/\\[()]/g, '');

  const doubleCount = (cleaned.match(/\$\$/g) || []).length;
  if (doubleCount % 2 !== 0) {
    const lastIdx = cleaned.lastIndexOf('$$');
    cleaned = cleaned.slice(0, lastIdx) + cleaned.slice(lastIdx + 2);
  }

  cleaned = cleaned
    .split('\n')
    .map((line) => {
      const stripped = line.replace(/\$\$/g, '');
      const singleCount = (stripped.match(/(?<!\\)\$/g) || []).length;
      if (singleCount % 2 !== 0) {
        const lastSingle = line.lastIndexOf('$');
        return line.slice(0, lastSingle) + line.slice(lastSingle + 1);
      }
      return line;
    })
    .join('\n');

  return cleaned;
};

const makeDefaultNotebook = (id = 'nb_default', name = 'NOTEBOOK_01') => ({
  id,
  name,
  chats: [{ id: `${id}_c1`, title: 'QUEST_01: EXAM PREP', messages: [NOTEBOOK_WELCOME_MSG] }],
  activeChatId: `${id}_c1`,
  notes: [],
});

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('tarz_dark');
    return saved !== null ? JSON.parse(saved) : true;
  });
  const [soundOn, setSoundOn] = useState(() => sfx.enabled);
  const [webSearch, setWebSearch] = useState(false);

  // Isolated Notebooks State
  const [notebooks, setNotebooks] = useState(() => {
    const saved = localStorage.getItem('tarz_notebooks_v2');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        // Fallback to default notebook if localStorage is corrupted
      }
    }
    return [makeDefaultNotebook()];
  });
  const [activeNotebookId, setActiveNotebookId] = useState(() => {
    return localStorage.getItem('tarz_active_nb') || 'nb_default';
  });
  const [nbMenuOpen, setNbMenuOpen] = useState(false);
  const [newNbModalOpen, setNewNbModalOpen] = useState(false);
  const [newNbName, setNewNbName] = useState('');

  const activeNotebook =
    notebooks.find((n) => n.id === activeNotebookId) || notebooks[0];

  // Models & Settings
  const [models, setModels] = useState(DEFAULT_MODELS);
  const [selectedModel, setSelectedModel] = useState(BASE_MODEL_ID);
  const [temperature, setTemperature] = useState(0.2);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pullingModel, setPullingModel] = useState(null);
  const [pullProgress, setPullProgress] = useState(0);
  const [deletingModel, setDeletingModel] = useState(null);

  // Lightbox Modal for Cited PDF Page Images
  const [previewPage, setPreviewPage] = useState(null);

  // Layout & Sub-Tabs
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftTab, setLeftTab] = useState('sources');
  const [nbSubMode, setNbSubMode] = useState('study');

  // Sources & Multi-Select Delete for PDFs
  const [sources, setSources] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [selectingDocs, setSelectingDocs] = useState(false);
  const [selectedDocs, setSelectedDocs] = useState([]);
  const fileInputRef = useRef(null);

  // Multi-Select Delete for Pinned Studio Notes
  const [selectingNotes, setSelectingNotes] = useState(false);
  const [selectedNoteIds, setSelectedNoteIds] = useState([]);

  // Exam MCQ Quiz State
  const [quizCount, setQuizCount] = useState(5);
  const [quizTopic, setQuizTopic] = useState('');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [userAnswers, setUserAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Chat Input & Streaming
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

  const bottomRef = useRef(null);
  const modelDropdownRef = useRef(null);
  const nbDropdownRef = useRef(null);
  const abortControllerRef = useRef(null);

  const activeChat =
    activeNotebook.chats.find((c) => c.id === activeNotebook.activeChatId) ||
    activeNotebook.chats[0];

  useEffect(() => localStorage.setItem('tarz_dark', JSON.stringify(darkMode)), [darkMode]);
  useEffect(() => localStorage.setItem('tarz_notebooks_v2', JSON.stringify(notebooks)), [notebooks]);
  useEffect(() => localStorage.setItem('tarz_active_nb', activeNotebook.id), [activeNotebook.id]);

  const updateNotebook = (nbId, updater) => {
    setNotebooks((prev) => prev.map((nb) => (nb.id === nbId ? updater(nb) : nb)));
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    sfx.setEnabled(next);
    if (next) sfx.playToggle();
  };

  const fetchSources = (nbId = activeNotebook.id) => {
    fetch(`/api/sources?notebook_id=${encodeURIComponent(nbId)}`)
      .then((r) => r.json())
      .then((d) => setSources(Array.isArray(d.sources) ? d.sources : []))
      .catch(() => setSources([]));
  };

  const refreshModels = () => {
    fetch('/api/models')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.models) && d.models.length > 0) {
          setModels(d.models);
          const installed = d.models.filter((m) => m.installed);
          if (installed.length && !installed.some((m) => m.id === selectedModel)) {
            setSelectedModel(
              installed.some((m) => m.id === BASE_MODEL_ID) ? BASE_MODEL_ID : installed[0].id
            );
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshModels();
  }, []);

  useEffect(() => {
    fetchSources(activeNotebook.id);
    setSelectedDocs([]);
    setSelectingDocs(false);
    setSelectedNoteIds([]);
    setSelectingNotes(false);
    setQuizQuestions([]);
    setUserAnswers({});
    setQuizSubmitted(false);
    setQuizError('');
  }, [activeNotebook.id]);

  useEffect(() => {
    const onOutside = (e) => {
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(e.target)) {
        setModelMenuOpen(false);
      }
      if (nbDropdownRef.current && !nbDropdownRef.current.contains(e.target)) {
        setNbMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeChat?.messages]);

  const buildPageImageUrl = (notebookId, filename, page) =>
    `/api/page-image?notebook_id=${encodeURIComponent(notebookId)}&filename=${encodeURIComponent(
      filename
    )}&page=${page}`;

  const handleCreateNotebook = (e) => {
    e.preventDefault();
    const label = (newNbName.trim() || `NOTEBOOK_0${notebooks.length + 1}`).toUpperCase();
    const id = `nb_${Date.now()}`;
    const created = makeDefaultNotebook(id, label);
    sfx.playSuccess();
    setNotebooks((prev) => [created, ...prev]);
    setActiveNotebookId(id);
    setNbSubMode('study');
    setLeftTab('sources');
    setNewNbName('');
    setNewNbModalOpen(false);
    setNbMenuOpen(false);
  };

  const handleDeleteNotebook = async (e, nbId) => {
    e.stopPropagation();
    if (notebooks.length <= 1 || loading) return;
    sfx.playClick();
    await fetch(`/api/notebooks/${encodeURIComponent(nbId)}`, { method: 'DELETE' }).catch(() => {});
    setNotebooks((prev) => {
      const remaining = prev.filter((n) => n.id !== nbId);
      if (nbId === activeNotebook.id) {
        setActiveNotebookId(remaining[0].id);
      }
      return remaining;
    });
  };

  const pullNewModel = async (e, modelId) => {
    e.stopPropagation();
    if (pullingModel) return;
    sfx.playClick();
    setPullingModel(modelId);
    setPullProgress(0);

    try {
      const res = await fetch('/api/models/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelId }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (typeof evt.percent === 'number') setPullProgress(evt.percent);
          } catch {
            // Skip malformed SSE line
          }
        }
      }
      refreshModels();
      setSelectedModel(modelId);
      sfx.playSuccess();
    } catch (err) {
      console.error('Model pull failed:', err);
    } finally {
      setPullingModel(null);
      setPullProgress(0);
    }
  };

  const deleteModel = async (e, modelId) => {
    e.stopPropagation();
    const isBase = modelId === BASE_MODEL_ID || modelId.startsWith(`${BASE_MODEL_ID}:`);
    if (isBase || deletingModel || pullingModel) return;
    if (!window.confirm(`Delete model "${modelId}" from local Ollama storage?`)) return;

    sfx.playClick();
    setDeletingModel(modelId);
    try {
      const res = await fetch(`/api/models/${encodeURIComponent(modelId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `HTTP ${res.status}`);
      }
      if (selectedModel === modelId) {
        setSelectedModel(BASE_MODEL_ID);
      }
      refreshModels();
      sfx.playSuccess();
    } catch (err) {
      console.error('Model delete failed:', err);
      alert(`Failed to delete ${modelId}: ${err.message}`);
    } finally {
      setDeletingModel(null);
    }
  };

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    sfx.playClick();
    setUploading(true);
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('notebook_id', activeNotebook.id);
        await fetch('/api/upload', { method: 'POST', body: formData });
      }
      fetchSources(activeNotebook.id);
      sfx.playSuccess();
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const toggleDocSelection = (fname) => {
    sfx.playClick();
    setSelectedDocs((prev) =>
      prev.includes(fname) ? prev.filter((f) => f !== fname) : [...prev, fname]
    );
  };

  const deleteSelectedDocs = async () => {
    if (!selectedDocs.length) return;
    sfx.playClick();
    setUploading(true);
    try {
      await fetch('/api/sources/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebook_id: activeNotebook.id,
          filenames: selectedDocs,
        }),
      });
      setSelectedDocs([]);
      setSelectingDocs(false);
      fetchSources(activeNotebook.id);
      sfx.playSuccess();
    } finally {
      setUploading(false);
    }
  };

  const createNewChat = () => {
    if (loading) return;
    sfx.playToggle();
    const newId = `c_${Date.now()}`;
    updateNotebook(activeNotebook.id, (nb) => ({
      ...nb,
      activeChatId: newId,
      chats: [
        { id: newId, title: `QUEST_${nb.chats.length + 1}`, messages: [NOTEBOOK_WELCOME_MSG] },
        ...nb.chats,
      ],
    }));
    setLeftTab('chats');
    setNbSubMode('study');
  };

  const deleteChat = (e, chatId) => {
    e.stopPropagation();
    if (loading) return;
    sfx.playClick();
    updateNotebook(activeNotebook.id, (nb) => {
      const filtered = nb.chats.filter((c) => c.id !== chatId);
      if (filtered.length === 0) {
        const fallback = {
          id: `c_${Date.now()}`,
          title: 'QUEST_01: EXAM PREP',
          messages: [NOTEBOOK_WELCOME_MSG],
        };
        return { ...nb, activeChatId: fallback.id, chats: [fallback] };
      }
      return {
        ...nb,
        activeChatId: chatId === nb.activeChatId ? filtered[0].id : nb.activeChatId,
        chats: filtered,
      };
    });
  };

  const updateCurrentMessages = (updater) => {
    updateNotebook(activeNotebook.id, (nb) => ({
      ...nb,
      chats: nb.chats.map((c) =>
        c.id === activeChat.id ? { ...c, messages: updater(c.messages) } : c
      ),
    }));
  };

  const stopGenerating = () => {
    if (abortControllerRef.current) {
      sfx.playClick();
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setLoading(false);
      updateCurrentMessages((msgs) => {
        const copy = [...msgs];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = {
          ...last,
          content: last.content
            ? `${last.content}\n\n- *[GENERATION HALTED BY USER]*`
            : '- *[GENERATION HALTED BY USER]*',
        };
        return copy;
      });
    }
  };

  const sendQuestion = async (overrideText, forceWeb = null, customWebQuery = '') => {
    const q = (overrideText ?? input).trim();
    if (!q || loading) return;

    const useWeb = forceWeb !== null ? forceWeb : webSearch;

    sfx.playSend();
    setInput('');
    setLoading(true);
    setNbSubMode('study');

    const recentHistory = activeChat.messages
      .slice(1)
      .filter((m) => m.content && m.content.trim())
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    const controller = new AbortController();
    abortControllerRef.current = controller;

    updateNotebook(activeNotebook.id, (nb) => ({
      ...nb,
      chats: nb.chats.map((c) => {
        if (c.id !== activeChat.id) return c;
        const isFirst = c.messages.length === 1;
        return {
          ...c,
          title: isFirst ? q.slice(0, 26).toUpperCase() + (q.length > 26 ? '..' : '') : c.title,
          messages: [
            ...c.messages,
            { role: 'user', content: q },
            { role: 'assistant', content: '', sources: [], pageRefs: [] },
          ],
        };
      }),
    }));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          history: recentHistory,
          notebook_id: activeNotebook.id,
          model: selectedModel,
          temperature,
          web_search: useWeb,
          web_query: customWebQuery,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          let event;
          try {
            event = JSON.parse(line.slice(6));
          } catch {
            continue;
          }

          if (event.type === 'sources') {
            updateCurrentMessages((msgs) => {
              const copy = [...msgs];
              copy[copy.length - 1] = {
                ...copy[copy.length - 1],
                sources: Array.isArray(event.sources) ? event.sources : [],
                pageRefs: Array.isArray(event.page_refs) ? event.page_refs : [],
              };
              return copy;
            });
          } else if (event.type === 'token') {
            fullText += event.content || '';

            const recentLines = fullText
              .split('\n')
              .map((l) => l.trim())
              .filter((l) => l.length > 8);
            const n = recentLines.length;
            if (
              n >= 3 &&
              recentLines[n - 1] === recentLines[n - 2] &&
              recentLines[n - 2] === recentLines[n - 3]
            ) {
              controller.abort();
              updateCurrentMessages((msgs) => {
                const copy = [...msgs];
                const deduped = fullText.split('\n').slice(0, -2).join('\n');
                copy[copy.length - 1] = {
                  ...copy[copy.length - 1],
                  content: `${deduped}\n\n- *[AUTO-HALTED REPETITION LOOP]*`,
                };
                return copy;
              });
              return;
            }

            sfx.playType();
            updateCurrentMessages((msgs) => {
              const copy = [...msgs];
              copy[copy.length - 1] = { ...copy[copy.length - 1], content: fullText };
              return copy;
            });
          }
        }
      }

      if (!fullText.trim()) {
        updateCurrentMessages((msgs) => {
          const copy = [...msgs];
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            content:
              '- *[NO RESPONSE GENERATED — CHECK THAT OLLAMA IS RUNNING AND THE SELECTED MODEL IS INSTALLED]*',
          };
          return copy;
        });
      } else {
        sfx.playSuccess();
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        updateCurrentMessages((msgs) => {
          const copy = [...msgs];
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            content: `- **ERROR:** ${err.message}`,
          };
          return copy;
        });
      }
    } finally {
      abortControllerRef.current = null;
      setLoading(false);
    }
  };

  // Exam MCQ Quiz Actions
  const startExamQuiz = async () => {
    if (quizLoading) return;
    sfx.playSend();
    setQuizLoading(true);
    setQuizError('');
    setQuizQuestions([]);
    setUserAnswers({});
    setQuizSubmitted(false);

    try {
      const res = await fetch('/api/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notebook_id: activeNotebook.id,
          num_questions: quizCount,
          topic: quizTopic,
          model: selectedModel,
        }),
      });
      const data = await res.json();
      if (data.error) {
        setQuizError(data.error);
      } else if (data.questions?.length) {
        setQuizQuestions(data.questions);
        sfx.playSuccess();
      } else {
        setQuizError('No questions returned. Upload a PDF to this notebook first.');
      }
    } catch (err) {
      setQuizError(err.message);
    } finally {
      setQuizLoading(false);
    }
  };

  const selectQuizOption = (qIdx, optIdx) => {
    if (quizSubmitted) return;
    sfx.playClick();
    setUserAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const submitExamQuiz = () => {
    sfx.playSuccess();
    setQuizSubmitted(true);
  };

  const quizScore = quizQuestions.reduce(
    (acc, q, idx) => (userAnswers[idx] === q.answer_index ? acc + 1 : acc),
    0
  );

  // Studio Notes Pinning & Multi-Select Delete
  const saveToNotes = (msg) => {
    sfx.playSuccess();
    updateNotebook(activeNotebook.id, (nb) => ({
      ...nb,
      notes: [
        {
          id: `note_${Date.now()}`,
          content: msg.content,
          sources: msg.sources || [],
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...nb.notes,
      ],
    }));
    setRightOpen(true);
  };

  const toggleNoteSelection = (noteId) => {
    sfx.playClick();
    setSelectedNoteIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  };

  const deleteSelectedNotes = () => {
    if (!selectedNoteIds.length) return;
    sfx.playClick();
    updateNotebook(activeNotebook.id, (nb) => ({
      ...nb,
      notes: nb.notes.filter((n) => !selectedNoteIds.includes(n.id)),
    }));
    setSelectedNoteIds([]);
    setSelectingNotes(false);
  };

  const copyMessage = (text, idx) => {
    sfx.playClick();
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const t = darkMode
    ? {
        bg: 'bg-zinc-950 text-zinc-100 crt-scanlines',
        pane: 'bg-zinc-900 border-zinc-700',
        surface: 'bg-zinc-800 border-zinc-600',
        card: 'bg-zinc-900/95 border-zinc-700 text-zinc-100',
        hover: 'hover:bg-zinc-800',
        muted: 'text-zinc-400',
        input: 'bg-zinc-900 text-zinc-100 placeholder-zinc-500',
        dropdown: 'bg-zinc-900 border-emerald-500',
        pill: 'bg-emerald-950 text-emerald-300 border-emerald-600',
        wordmark: 'tarz-wordmark-dark',
      }
    : {
        bg: 'bg-[#e6e2d8] text-stone-900',
        pane: 'bg-[#f1ede4] border-stone-500',
        surface: 'bg-[#e8e3d8] border-stone-500',
        card: 'bg-[#faf8f3] border-stone-500 text-stone-900',
        hover: 'hover:bg-[#dfd9cc]',
        muted: 'text-stone-600',
        input: 'bg-[#faf8f3] text-stone-900 placeholder-stone-400',
        dropdown: 'bg-[#faf8f3] border-stone-700',
        pill: 'bg-emerald-100/90 text-emerald-900 border-emerald-700',
        wordmark: 'tarz-wordmark-light',
      };

  const installedModels = models.filter((m) => m.installed);

  return (
    <div className={`flex flex-col h-screen overflow-hidden ${t.bg}`}>
      {/* TOP 16-BIT TERMINAL BAR */}
      <header className={`relative h-14 px-4 border-b-2 flex items-center justify-between shrink-0 gap-2 ${t.pane}`}>
        {(loading || quizLoading) && (
          <div className="absolute bottom-0 left-0 right-0 h-1 overflow-hidden bg-emerald-950">
            <div className="w-1/3 h-full bg-emerald-400 animate-pixel-sweep" />
          </div>
        )}

        {/* LEFT: SIDEBAR TOGGLE + WORDMARK + NOTEBOOK DROPDOWN + NEW NOTEBOOK */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => {
              sfx.playClick();
              setLeftOpen(!leftOpen);
            }}
            className={`p-2 pixel-btn cursor-pointer shrink-0 ${t.surface} ${t.hover}`}
            title="Toggle Sources Panel"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center tracking-widest select-none shrink-0">
            {['T', '.', 'A', '.', 'R', '.', 'Z'].map((char, idx) => (
              <span
                key={idx}
                style={{ animationDelay: `${idx * 0.12}s` }}
                className={`font-pixel-title text-base sm:text-xl tarz-char ${t.wordmark}`}
              >
                {char}
              </span>
            ))}
          </div>

          {/* HEADER NOTEBOOK DROPDOWN */}
          <div className="relative" ref={nbDropdownRef}>
            <button
              onClick={() => {
                sfx.playClick();
                setNbMenuOpen(!nbMenuOpen);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 pixel-btn font-pixel-ui text-[11px] cursor-pointer max-w-44 sm:max-w-60 ${t.card}`}
              title="Switch or Create Notebook"
            >
              <Folder className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="truncate font-bold">{activeNotebook.name}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </button>

            {nbMenuOpen && (
              <div className={`absolute left-0 mt-2 w-64 pixel-box p-2 z-50 animate-pixel-pop ${t.dropdown}`}>
                <div className={`px-2 py-1 font-pixel-ui text-[9px] uppercase border-b-2 mb-1.5 ${t.muted}`}>
                  NOTEBOOKS ({notebooks.length})
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1">
                  {notebooks.map((nb) => (
                    <div
                      key={nb.id}
                      onClick={() => {
                        sfx.playToggle();
                        setActiveNotebookId(nb.id);
                        setNbMenuOpen(false);
                      }}
                      className={`flex items-center justify-between px-2.5 py-2 font-pixel-ui text-xs cursor-pointer border-2 ${
                        nb.id === activeNotebook.id
                          ? 'bg-emerald-600/20 border-emerald-500 font-bold'
                          : `border-transparent ${t.hover}`
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Folder className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{nb.name}</span>
                      </div>
                      {notebooks.length > 1 && (
                        <button
                          onClick={(e) => handleDeleteNotebook(e, nb.id)}
                          className="p-1 hover:text-rose-500"
                          title="Delete Notebook"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setNbMenuOpen(false);
                    setNewNbModalOpen(true);
                  }}
                  className="w-full mt-2 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-pixel-ui text-[10px] pixel-btn flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>+ NEW NOTEBOOK</span>
                </button>
              </div>
            )}
          </div>

          <button
            onClick={() => {
              sfx.playClick();
              setNewNbModalOpen(true);
            }}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-pixel-ui text-[10px] pixel-btn cursor-pointer shrink-0"
            title="Create New Notebook"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>+ NEW</span>
          </button>
        </div>

        {/* RIGHT: MODEL DROPDOWN, SOUND, THEME, NOTES TOGGLE */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative" ref={modelDropdownRef}>
            <button
              onClick={() => {
                sfx.playClick();
                setModelMenuOpen(!modelMenuOpen);
                if (!modelMenuOpen) refreshModels();
              }}
              disabled={loading || quizLoading}
              className={`flex items-center gap-2 px-3 py-1.5 pixel-btn font-pixel-ui text-xs cursor-pointer ${t.surface} ${t.hover}`}
            >
              <span
                className={`w-2 h-2 ${
                  loading || quizLoading ? 'bg-emerald-400 animate-ping' : 'bg-emerald-600'
                }`}
              />
              <Cpu className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden md:inline">{selectedModel}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {modelMenuOpen && (
              <div
                className={`absolute right-0 mt-2 w-80 pixel-box p-2 z-50 animate-pixel-pop ${t.dropdown}`}
              >
                <div className={`px-2 py-1.5 font-pixel-ui text-[10px] uppercase border-b-2 mb-1.5 ${t.muted}`}>
                  SELECT CARTRIDGE / MODEL
                </div>
                <div className="space-y-1.5 max-h-80 overflow-y-auto">
                  {models.map((m) => {
                    const isPulling = pullingModel === m.id;
                    const isDeleting = deletingModel === m.id;
                    const isBase =
                      m.is_base ||
                      m.id === BASE_MODEL_ID ||
                      m.id.startsWith(`${BASE_MODEL_ID}:`);

                    return (
                      <div
                        key={m.id}
                        onClick={() => {
                          if (m.installed && !isDeleting) {
                            sfx.playToggle();
                            setSelectedModel(m.id);
                            setModelMenuOpen(false);
                          }
                        }}
                        className={`p-2.5 border-2 transition ${
                          m.id === selectedModel
                            ? 'bg-emerald-600/20 border-emerald-600'
                            : m.installed
                            ? `border-stone-400/50 cursor-pointer ${t.hover}`
                            : 'border-stone-400/30 opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-pixel-ui text-xs font-bold truncate">{m.name || m.id}</span>
                            {isBase && (
                              <span className={`font-pixel-ui text-[9px] px-1.5 py-0.5 border shrink-0 ${t.pill}`}>
                                BASE
                              </span>
                            )}
                            {!isBase && m.tag && (
                              <span className={`font-pixel-ui text-[9px] px-1.5 py-0.5 border shrink-0 ${t.pill}`}>
                                {m.tag}
                              </span>
                            )}
                          </div>

                          {m.installed ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {m.id === selectedModel && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                              {!isBase && (
                                <button
                                  type="button"
                                  onClick={(e) => deleteModel(e, m.id)}
                                  disabled={isDeleting || !!pullingModel}
                                  title={`Delete ${m.id}`}
                                  className="p-1 text-rose-500 hover:bg-rose-600/20 border border-transparent hover:border-rose-500/50 cursor-pointer"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => pullNewModel(e, m.id)}
                              disabled={!!pullingModel}
                              className="flex items-center gap-1 px-2 py-1 bg-emerald-700 hover:bg-emerald-600 text-white font-pixel-ui text-[10px] border border-emerald-300 shrink-0 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>{isPulling ? `${pullProgress}%` : m.size}</span>
                            </button>
                          )}
                        </div>
                        {m.description && (
                          <p className={`text-[11px] mt-1 leading-snug ${t.muted}`}>{m.description}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={toggleSound}
            className={`p-2 pixel-btn cursor-pointer ${t.surface} ${t.hover}`}
            title={soundOn ? 'Mute 8-Bit SFX' : 'Enable 8-Bit SFX'}
          >
            {soundOn ? (
              <Volume2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <VolumeX className="w-4 h-4 opacity-50" />
            )}
          </button>

          <button
            onClick={() => {
              sfx.playToggle();
              setDarkMode(!darkMode);
            }}
            className={`p-2 pixel-btn cursor-pointer ${t.surface} ${t.hover}`}
            title="Toggle Dark / Warm Off-White Theme"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-stone-800" />}
          </button>

          <button
            onClick={() => {
              sfx.playClick();
              setRightOpen(!rightOpen);
            }}
            className={`p-2 pixel-btn cursor-pointer ${t.surface} ${t.hover}`}
            title="Toggle Studio Notes"
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* THREE-PANE PIXEL WORKSPACE */}
      <div className="flex-1 flex overflow-hidden p-3 gap-3">
        {/* LEFT PANE: NOTEBOOK SOURCES & CHAT LOGS */}
        <aside
          className={`${
            leftOpen ? 'w-72 opacity-100' : 'w-0 opacity-0 pointer-events-none hidden'
          } shrink-0 pixel-box flex flex-col overflow-hidden ${t.pane}`}
        >
          <div className="p-3 space-y-2.5">
            <button
              onClick={createNewChat}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-600 text-white font-pixel-ui text-xs pixel-btn cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>NEW STUDY CHAT</span>
            </button>

            <div className={`grid grid-cols-2 p-1 border-2 font-pixel-ui text-[11px] ${t.surface}`}>
              <button
                onClick={() => {
                  sfx.playClick();
                  setLeftTab('sources');
                }}
                className={`py-1.5 cursor-pointer ${
                  leftTab === 'sources' ? 'bg-emerald-700 text-white' : t.muted
                }`}
              >
                DOCS ({sources.length})
              </button>
              <button
                onClick={() => {
                  sfx.playClick();
                  setLeftTab('chats');
                }}
                className={`py-1.5 cursor-pointer ${
                  leftTab === 'chats' ? 'bg-emerald-700 text-white' : t.muted
                }`}
              >
                LOGS ({activeNotebook.chats.length})
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 space-y-2">
            {leftTab === 'sources' ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  multiple
                  onChange={handleUpload}
                  className="hidden"
                />
                <div className="flex gap-1.5">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 border-2 border-dashed font-pixel-ui text-[11px] cursor-pointer ${
                      darkMode
                        ? 'border-zinc-500 hover:border-emerald-400 text-zinc-200'
                        : 'border-stone-500 hover:border-emerald-700 text-stone-800'
                    }`}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                        <span>SYNCING...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-emerald-600" />
                        <span>+ LOAD PDF</span>
                      </>
                    )}
                  </button>

                  {sources.length > 0 && (
                    <button
                      onClick={() => {
                        sfx.playClick();
                        setSelectingDocs(!selectingDocs);
                        setSelectedDocs([]);
                      }}
                      className={`px-2 py-2 border-2 font-pixel-ui text-[10px] cursor-pointer ${
                        selectingDocs ? 'bg-rose-600 text-white border-rose-300' : `${t.surface} ${t.hover}`
                      }`}
                      title="Select PDFs to Delete"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {selectingDocs && (
                  <div className="flex items-center justify-between gap-1.5 pt-1 animate-pixel-pop">
                    <button
                      onClick={() =>
                        setSelectedDocs(
                          selectedDocs.length === sources.length ? [] : sources.map((s) => s.name)
                        )
                      }
                      className={`px-2 py-1 border font-pixel-ui text-[10px] cursor-pointer ${t.surface}`}
                    >
                      {selectedDocs.length === sources.length ? 'NONE' : 'ALL'}
                    </button>
                    <button
                      onClick={deleteSelectedDocs}
                      disabled={!selectedDocs.length || uploading}
                      className="flex-1 py-1 px-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-pixel-ui text-[10px] border border-rose-300 cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>DELETE ({selectedDocs.length})</span>
                    </button>
                  </div>
                )}

                <div className="pt-1 space-y-2">
                  {sources.length === 0 ? (
                    <p className={`text-xs text-center py-6 ${t.muted}`}>
                      NO PDF IN {activeNotebook.name}
                    </p>
                  ) : (
                    sources.map((src, i) => {
                      const isChecked = selectedDocs.includes(src.name);
                      return (
                        <div
                          key={i}
                          onClick={() => selectingDocs && toggleDocSelection(src.name)}
                          className={`flex items-center gap-2.5 p-2.5 pixel-box-sm text-xs ${
                            selectingDocs ? 'cursor-pointer' : ''
                          } ${isChecked ? 'border-rose-500 bg-rose-500/10' : t.card}`}
                        >
                          {selectingDocs ? (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="accent-rose-600 w-3.5 h-3.5 shrink-0"
                            />
                          ) : (
                            <div className="p-1.5 bg-emerald-600/15 border border-emerald-600 text-emerald-600 shrink-0">
                              <FileText className="w-3.5 h-3.5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold truncate">{src.name}</p>
                            <p className={`text-[10px] ${t.muted}`}>
                              {src.pages} PG · {src.size_kb} KB
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              activeNotebook.chats.map((chat) => {
                const isActive = chat.id === activeChat.id;
                return (
                  <div
                    key={chat.id}
                    onClick={() => {
                      if (!loading) {
                        sfx.playClick();
                        updateNotebook(activeNotebook.id, (nb) => ({ ...nb, activeChatId: chat.id }));
                        setNbSubMode('study');
                      }
                    }}
                    className={`group flex items-center justify-between px-3 py-2.5 font-pixel-ui text-[11px] cursor-pointer border-2 ${
                      isActive
                        ? `${t.card} border-emerald-600`
                        : `border-transparent ${t.muted} ${t.hover}`
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <MessageSquare className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-600' : ''}`} />
                      <span className="truncate">{chat.title}</span>
                    </div>
                    <button
                      onClick={(e) => deleteChat(e, chat.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className={`p-3 border-t-2 space-y-2.5 ${darkMode ? 'border-zinc-700' : 'border-stone-500'}`}>
            <button
              onClick={() => {
                sfx.playClick();
                setSettingsOpen(true);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 font-pixel-ui text-xs pixel-btn cursor-pointer ${t.surface} ${t.hover}`}
            >
              <Settings className="w-4 h-4 text-emerald-600" />
              <span>SETTINGS</span>
            </button>

            <div className="pt-1 text-center select-none">
              <span className={`font-pixel-ui text-[9px] tracking-widest uppercase opacity-65 ${t.muted}`}>
                SYS // MADE BY <span className="text-emerald-500 font-bold">C0UGARCLAW</span>
              </span>
            </div>
          </div>
        </aside>

        {/* CENTER PANE: NOTEBOOK STUDY CHAT OR EXAM MCQ SIMULATOR */}
        <main className={`flex-1 pixel-box flex flex-col min-w-0 overflow-hidden ${t.pane}`}>
          {/* WORKSPACE SUB-HEADER */}
          <div className="px-5 py-2.5 border-b-2 border-inherit flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div>
              <h2 className="font-pixel-ui text-sm sm:text-base font-bold tracking-wide">
                {nbSubMode === 'study' ? activeChat.title : `${activeNotebook.name} · EXAM ARENA`}
              </h2>
              <p className={`text-[11px] ${t.muted}`}>
                NOTEBOOK: {activeNotebook.name} · [{sources.length} SOURCE(S)] · {selectedModel}
              </p>
            </div>

            <div className={`flex p-1 border-2 font-pixel-ui text-[11px] ${t.surface}`}>
              <button
                onClick={() => {
                  sfx.playClick();
                  setNbSubMode('study');
                }}
                className={`flex items-center gap-1.5 px-3 py-1 cursor-pointer ${
                  nbSubMode === 'study' ? 'bg-emerald-700 text-white' : t.muted
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>STUDY CHAT</span>
              </button>
              <button
                onClick={() => {
                  sfx.playClick();
                  setNbSubMode('quiz');
                }}
                className={`flex items-center gap-1.5 px-3 py-1 cursor-pointer ${
                  nbSubMode === 'quiz' ? 'bg-emerald-700 text-white' : t.muted
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>EXAM QUIZ</span>
              </button>
            </div>
          </div>

          {nbSubMode === 'study' ? (
            <>
              <div className="flex-1 overflow-y-auto px-5 py-5">
                <div className="max-w-3xl mx-auto space-y-5">
                  {activeChat.messages.length === 1 && (
                    <div className="flex flex-wrap gap-2 animate-pixel-pop">
                      {NOTEBOOK_PROMPTS.map((qp, i) => (
                        <button
                          key={i}
                          onClick={() => sendQuestion(qp)}
                          className={`text-xs px-3 py-2 pixel-btn cursor-pointer flex items-center gap-1.5 ${t.card} ${t.hover}`}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{qp}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {activeChat.messages.map((msg, idx) => {
                    const isThinkingThis = loading && idx === activeChat.messages.length - 1 && !msg.content;
                    const isStreamingThis = loading && idx === activeChat.messages.length - 1;
                    const prevUserPrompt =
                      idx > 0 && activeChat.messages[idx - 1]?.role === 'user'
                        ? activeChat.messages[idx - 1].content
                        : '';
                    return (
                      <div
                        key={idx}
                        className={`animate-pixel-pop flex ${
                          msg.role === 'user' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <div className="px-4 py-3 bg-emerald-700 border-2 border-emerald-400 text-white text-sm max-w-[80%] pixel-box-sm">
                            {msg.content}
                          </div>
                        ) : (
                          <div className={`group relative w-full pixel-box-sm p-5 overflow-hidden ${t.card}`}>
                            {isThinkingThis ? (
                              <MatrixLoader sourceCount={sources.length} model={selectedModel} />
                            ) : (
                              <div className="pixel-prose text-sm">
                                <ReactMarkdown
                                  remarkPlugins={[remarkGfm, remarkMath]}
                                  rehypePlugins={[[rehypeKatex, KATEX_OPTIONS]]}
                                >
                                  {formatMath(msg.content)}
                                </ReactMarkdown>
                                {isStreamingThis && (
                                  <span className="inline-block w-2 h-4 ml-1 align-middle bg-emerald-500 animate-pixel-cursor" />
                                )}
                              </div>
                            )}

                            {/* CITED PDF PAGE PREVIEWS (DIAGRAMS / FIGURES) */}
                            {msg.pageRefs?.length > 0 && (
                              <div
                                className={`mt-4 pt-3 border-t-2 ${
                                  darkMode ? 'border-zinc-700/80' : 'border-stone-300'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 mb-2 font-pixel-ui text-[10px] text-emerald-500">
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  <span>CITED PDF PAGES ({msg.pageRefs.length}) — CLICK TO ZOOM</span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                  {msg.pageRefs.map((ref, pIdx) => {
                                    const imgUrl = buildPageImageUrl(
                                      activeNotebook.id,
                                      ref.source,
                                      ref.page
                                    );
                                    return (
                                      <button
                                        key={`${ref.source}-${ref.page}-${pIdx}`}
                                        type="button"
                                        onClick={() => {
                                          sfx.playClick();
                                          setPreviewPage({
                                            url: imgUrl,
                                            source: ref.source,
                                            page: ref.page,
                                          });
                                        }}
                                        className={`group/img relative border-2 overflow-hidden text-left cursor-pointer transition ${
                                          darkMode
                                            ? 'border-zinc-700 hover:border-emerald-500 bg-zinc-950'
                                            : 'border-stone-400 hover:border-emerald-700 bg-white'
                                        }`}
                                      >
                                        <div className="relative h-32 overflow-hidden bg-white">
                                          <img
                                            src={imgUrl}
                                            alt={`${ref.source} page ${ref.page}`}
                                            loading="lazy"
                                            className="w-full h-full object-cover object-top group-hover/img:scale-105 transition-transform"
                                          />
                                          <span className="absolute top-1.5 right-1.5 p-1 bg-zinc-950/80 text-emerald-400 border border-emerald-500/50 opacity-0 group-hover/img:opacity-100 transition-opacity">
                                            <ZoomIn className="w-3 h-3" />
                                          </span>
                                        </div>
                                        <div className="px-2 py-1 font-pixel-ui text-[9px] truncate">
                                          {ref.source} · p.{ref.page}
                                        </div>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {msg.content && (
                              <div
                                className={`mt-4 pt-3 border-t-2 flex flex-wrap items-center justify-between gap-2 ${
                                  darkMode ? 'border-zinc-700' : 'border-stone-300'
                                }`}
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {msg.sources?.map((src, i) => (
                                    <span
                                      key={i}
                                      className={`inline-flex items-center gap-1 font-pixel-ui text-[10px] px-2 py-0.5 border ${t.pill}`}
                                    >
                                      <BookOpen className="w-3 h-3" />
                                      {src}
                                    </span>
                                  ))}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {idx > 0 && prevUserPrompt && !loading && (
                                    <button
                                      onClick={() => {
                                        const boldTerms = [...msg.content.matchAll(/\*\*([^*]+)\*\*/g)]
                                          .map((m) => m[1].trim())
                                          .filter((term) => term.length > 2 && !term.includes('$'))
                                          .slice(0, 5);
                                        const fallbackSnippet = msg.content
                                          .replace(/[#*_`$\\]/g, ' ')
                                          .replace(/\s+/g, ' ')
                                          .trim()
                                          .slice(0, 140);
                                        const extractedTopic =
                                          boldTerms.length > 0 ? boldTerms.join(' ') : fallbackSnippet;

                                        sendQuestion(
                                          `Using web results, expand in deeper detail on the concepts covered above (${prevUserPrompt})`,
                                          true,
                                          extractedTopic
                                        );
                                      }}
                                      className={`flex items-center gap-1 px-2.5 py-1 font-pixel-ui text-[10px] border cursor-pointer ${t.surface} ${t.hover}`}
                                      title="Search the web using the generated answer's topics"
                                    >
                                      <Globe className="w-3 h-3 text-emerald-500" />
                                      <span>WEB EXPAND</span>
                                    </button>
                                  )}

                                  <button
                                    onClick={() => saveToNotes(msg)}
                                    className={`flex items-center gap-1 px-2.5 py-1 font-pixel-ui text-[10px] border cursor-pointer ${t.surface} ${t.hover}`}
                                    title="Pin to Studio Notes"
                                  >
                                    <Bookmark className="w-3 h-3 text-emerald-600" />
                                    <span>PIN NOTE</span>
                                  </button>

                                  <button
                                    onClick={() => copyMessage(msg.content, idx)}
                                    className={`p-1.5 border cursor-pointer ${t.surface} ${t.hover}`}
                                    title="Copy"
                                  >
                                    {copiedIdx === idx ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
              </div>

              {/* PROMPT COMPOSER WITH WEB TOGGLE & RUN / STOP */}
              <div className="p-4 pt-2">
                <div className="max-w-3xl mx-auto space-y-1.5">
                  <div className={loading ? 'pixel-chaser-wrapper' : ''}>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!loading) sendQuestion();
                      }}
                      className={`flex items-center gap-2 border-2 px-3.5 py-2.5 ${
                        loading
                          ? 'border-transparent'
                          : darkMode
                          ? 'border-zinc-600 focus-within:border-emerald-500'
                          : 'border-stone-600 focus-within:border-emerald-700'
                      } ${t.input}`}
                    >
                      <span className="font-pixel-title text-xs text-emerald-600">&gt;</span>
                      <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        disabled={loading}
                        placeholder={
                          loading
                            ? `${selectedModel} STREAMING... HIT STOP TO HALT`
                            : webSearch
                            ? `QUERY ${activeNotebook.name} + LIVE WEB...`
                            : `QUERY ${activeNotebook.name} (${sources.length} PDF)...`
                        }
                        className="flex-1 bg-transparent text-sm focus:outline-none disabled:opacity-70"
                      />

                      <button
                        type="button"
                        onClick={() => {
                          sfx.playToggle();
                          setWebSearch(!webSearch);
                        }}
                        disabled={loading}
                        className={`px-2.5 py-2 font-pixel-ui text-[10px] border-2 flex items-center gap-1 cursor-pointer shrink-0 transition ${
                          webSearch
                            ? 'bg-emerald-700/30 border-emerald-400 text-emerald-300'
                            : `${t.surface} ${t.muted} opacity-75 hover:opacity-100`
                        }`}
                        title={
                          webSearch
                            ? 'Web Search ON: Uses PDFs + Live Web'
                            : 'Web Search OFF: Strictly uses Notebook PDFs'
                        }
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{webSearch ? 'WEB: ON' : 'WEB: OFF'}</span>
                      </button>

                      {loading ? (
                        <button
                          type="button"
                          onClick={stopGenerating}
                          className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 border-rose-300 text-white font-pixel-ui text-xs pixel-btn flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>STOP</span>
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={!input.trim()}
                          className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-pixel-ui text-xs pixel-btn flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <span>RUN</span>
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </form>
                  </div>

                  <div className="flex items-center justify-between px-1 select-none">
                    <span className={`font-pixel-ui text-[9px] tracking-wider opacity-55 ${t.muted}`}>
                      MODE: {webSearch ? 'HYBRID [PDF + DUCKDUCKGO WEB]' : 'ISOLATED [PDF ONLY]'}
                    </span>
                    <span className={`font-pixel-ui text-[9px] tracking-widest opacity-55 ${t.muted}`}>
                      MADE BY C0UGARCLAW
                    </span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* INTERACTIVE EXAM MCQ ARENA */
            <div className="flex-1 overflow-y-auto px-5 py-6">
              <div className="max-w-3xl mx-auto space-y-5">
                <div className={`p-4 pixel-box-sm space-y-3 ${t.card}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-emerald-500" />
                      <span className="font-pixel-ui text-xs font-bold">MCQ PRACTICE EXAM</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className={`font-pixel-ui text-[10px] ${t.muted}`}>QUESTIONS:</label>
                      <select
                        value={quizCount}
                        onChange={(e) => setQuizCount(Number(e.target.value))}
                        disabled={quizLoading}
                        className={`border-2 px-2 py-1 font-pixel-ui text-xs ${t.surface}`}
                      >
                        <option value={3}>3 MCQs</option>
                        <option value={5}>5 MCQs</option>
                        <option value={10}>10 MCQs</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={quizTopic}
                      onChange={(e) => setQuizTopic(e.target.value)}
                      placeholder="Optional focus topic (e.g., Wave Equation, Thermodynamics)..."
                      className={`flex-1 border-2 px-3 py-2 text-xs focus:outline-none ${t.input} ${
                        darkMode ? 'border-zinc-600' : 'border-stone-500'
                      }`}
                    />
                    <button
                      onClick={startExamQuiz}
                      disabled={quizLoading || sources.length === 0}
                      className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-pixel-ui text-xs pixel-btn cursor-pointer shrink-0"
                    >
                      {quizLoading ? 'GENERATING...' : 'GENERATE EXAM'}
                    </button>
                  </div>

                  {sources.length === 0 && (
                    <p className="text-xs text-amber-500 font-pixel-ui">
                      * LOAD AT LEAST ONE PDF INTO {activeNotebook.name} TO START AN EXAM.
                    </p>
                  )}
                </div>

                {quizLoading && <MatrixLoader sourceCount={sources.length} model={selectedModel} />}

                {quizError && (
                  <div className="p-4 border-2 border-rose-500 bg-rose-500/10 text-rose-400 text-xs font-pixel-ui">
                    ERROR: {quizError}
                  </div>
                )}

                {quizSubmitted && quizQuestions.length > 0 && (
                  <div className="p-4 pixel-box bg-emerald-700 border-emerald-300 text-white flex flex-wrap items-center justify-between gap-3 animate-pixel-pop">
                    <div className="flex items-center gap-3">
                      <Award className="w-7 h-7 text-amber-300 shrink-0" />
                      <div>
                        <p className="font-pixel-title text-sm">
                          SCORE: {quizScore} / {quizQuestions.length} (
                          {Math.round((quizScore / quizQuestions.length) * 100)}%)
                        </p>
                        <p className="text-xs opacity-90 mt-1">
                          Review explanations below or hit Retake to test again.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        sfx.playClick();
                        setUserAnswers({});
                        setQuizSubmitted(false);
                      }}
                      className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-emerald-300 border border-emerald-400 font-pixel-ui text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>RETAKE</span>
                    </button>
                  </div>
                )}

                {quizQuestions.map((q, qIdx) => {
                  const chosen = userAnswers[qIdx];
                  return (
                    <div key={qIdx} className={`p-5 pixel-box-sm space-y-3.5 animate-pixel-pop ${t.card}`}>
                      <div className="flex items-start gap-2.5">
                        <span className="px-2 py-0.5 bg-emerald-700 text-white font-pixel-ui text-xs shrink-0">
                          Q{qIdx + 1}
                        </span>
                        <div className="pixel-prose text-sm font-semibold flex-1">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm, remarkMath]}
                            rehypePlugins={[[rehypeKatex, KATEX_OPTIONS]]}
                          >
                            {formatMath(q.question)}
                          </ReactMarkdown>
                        </div>
                      </div>

                      <div className="space-y-2 pt-1">
                        {q.options.map((opt, optIdx) => {
                          const letter = ['A', 'B', 'C', 'D'][optIdx] || optIdx + 1;
                          const isSelected = chosen === optIdx;
                          const isCorrect = q.answer_index === optIdx;

                          let btnStyle = `${t.surface} ${t.hover}`;
                          if (!quizSubmitted && isSelected) {
                            btnStyle = 'bg-emerald-600/25 border-emerald-500 ring-1 ring-emerald-400';
                          } else if (quizSubmitted) {
                            if (isCorrect) {
                              btnStyle = 'bg-emerald-600/30 border-emerald-500 text-emerald-300';
                            } else if (isSelected && !isCorrect) {
                              btnStyle = 'bg-rose-600/25 border-rose-500 text-rose-300';
                            } else {
                              btnStyle = `${t.surface} opacity-65`;
                            }
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => selectQuizOption(qIdx, optIdx)}
                              className={`w-full text-left p-3 border-2 flex items-center gap-3 transition cursor-pointer ${btnStyle}`}
                            >
                              <span className="w-6 h-6 flex items-center justify-center border font-pixel-ui text-xs font-bold shrink-0">
                                {letter}
                              </span>
                              <div className="pixel-prose text-xs sm:text-sm flex-1">
                                <ReactMarkdown
                                  remarkPlugins={[remarkGfm, remarkMath]}
                                  rehypePlugins={[[rehypeKatex, KATEX_OPTIONS]]}
                                >
                                  {formatMath(opt)}
                                </ReactMarkdown>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {quizSubmitted && q.explanation && (
                        <div className="mt-3 p-3 border-l-4 border-emerald-500 bg-emerald-500/10 text-xs">
                          <span className="font-pixel-ui text-[10px] text-emerald-400 block mb-1">
                            EXPLANATION:
                          </span>
                          <div className="pixel-prose">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm, remarkMath]}
                              rehypePlugins={[[rehypeKatex, KATEX_OPTIONS]]}
                            >
                              {formatMath(q.explanation)}
                            </ReactMarkdown>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {quizQuestions.length > 0 && !quizSubmitted && (
                  <div className="flex justify-end pb-6">
                    <button
                      onClick={submitExamQuiz}
                      disabled={Object.keys(userAnswers).length < quizQuestions.length}
                      className="px-6 py-3 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-white font-pixel-ui text-xs pixel-btn cursor-pointer"
                    >
                      SUBMIT EXAM ({Object.keys(userAnswers).length}/{quizQuestions.length} ANSWERED)
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

        {/* RIGHT PANE: STUDIO NOTES WITH MULTI-SELECT DELETE */}
        <aside
          className={`${
            rightOpen ? 'w-72 opacity-100' : 'w-0 opacity-0 pointer-events-none hidden'
          } shrink-0 pixel-box flex flex-col overflow-hidden ${t.pane}`}
        >
          <div className="px-3 py-2.5 border-b-2 border-inherit flex items-center justify-between gap-1">
            <span className="font-pixel-ui text-xs font-bold text-emerald-600 truncate">
              NOTES [{activeNotebook.notes.length}]
            </span>

            {activeNotebook.notes.length > 0 && (
              <div className="flex items-center gap-1">
                {selectingNotes && (
                  <>
                    <button
                      onClick={() =>
                        setSelectedNoteIds(
                          selectedNoteIds.length === activeNotebook.notes.length
                            ? []
                            : activeNotebook.notes.map((n) => n.id)
                        )
                      }
                      className={`px-1.5 py-0.5 border font-pixel-ui text-[9px] cursor-pointer ${t.surface}`}
                    >
                      ALL
                    </button>
                    <button
                      onClick={deleteSelectedNotes}
                      disabled={!selectedNoteIds.length}
                      className="px-1.5 py-0.5 bg-rose-600 disabled:opacity-40 text-white font-pixel-ui text-[9px] border border-rose-300 cursor-pointer flex items-center gap-0.5"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                      <span>({selectedNoteIds.length})</span>
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    sfx.playClick();
                    setSelectingNotes(!selectingNotes);
                    setSelectedNoteIds([]);
                  }}
                  className={`px-1.5 py-0.5 border font-pixel-ui text-[9px] cursor-pointer ${
                    selectingNotes ? 'bg-rose-600 text-white border-rose-300' : `${t.surface} ${t.hover}`
                  }`}
                  title="Select notes to delete"
                >
                  {selectingNotes ? 'DONE' : 'SELECT'}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {activeNotebook.notes.length === 0 ? (
              <div className={`text-center py-10 px-4 space-y-2 ${t.muted}`}>
                <Bookmark className="w-5 h-5 mx-auto opacity-60" />
                <p className="text-xs">
                  Hit <strong>PIN NOTE</strong> on any response to save study points to{' '}
                  <strong>{activeNotebook.name}</strong>.
                </p>
              </div>
            ) : (
              activeNotebook.notes.map((note) => {
                const isChecked = selectedNoteIds.includes(note.id);
                return (
                  <div
                    key={note.id}
                    onClick={() => selectingNotes && toggleNoteSelection(note.id)}
                    className={`animate-pixel-pop p-3 pixel-box-sm text-xs space-y-2 relative group ${
                      selectingNotes ? 'cursor-pointer' : ''
                    } ${isChecked ? 'border-rose-500 bg-rose-500/10' : t.card}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {selectingNotes && (
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="accent-rose-600 w-3.5 h-3.5"
                          />
                        )}
                        <span className={`font-pixel-ui text-[10px] ${t.muted}`}>{note.time}</span>
                      </div>
                      {!selectingNotes && (
                        <button
                          onClick={() => {
                            sfx.playClick();
                            updateNotebook(activeNotebook.id, (nb) => ({
                              ...nb,
                              notes: nb.notes.filter((n) => n.id !== note.id),
                            }));
                          }}
                          className="opacity-0 group-hover:opacity-100 text-stone-400 hover:text-rose-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="pixel-prose text-xs line-clamp-6 leading-relaxed">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm, remarkMath]}
                        rehypePlugins={[[rehypeKatex, KATEX_OPTIONS]]}
                      >
                        {formatMath(note.content)}
                      </ReactMarkdown>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {/* PDF PAGE LIGHTBOX MODAL */}
      {previewPage && (
        <div
          onClick={() => setPreviewPage(null)}
          className="fixed inset-0 bg-black/85 flex items-center justify-center z-50 p-4 animate-pixel-pop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`max-w-4xl w-full max-h-[92vh] pixel-box flex flex-col overflow-hidden ${t.dropdown}`}
          >
            <div className="px-4 py-2.5 border-b-2 border-stone-500/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="font-pixel-ui text-xs font-bold truncate">
                  {previewPage.source} — PAGE {previewPage.page}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPage(null)}
                className={`p-1 border cursor-pointer ${t.surface}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-zinc-950 flex justify-center">
              <img
                src={previewPage.url}
                alt={`${previewPage.source} page ${previewPage.page}`}
                className="max-w-full h-auto shadow-2xl bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* NEW NOTEBOOK MODAL */}
      {newNbModalOpen && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4 animate-pixel-pop">
          <form
            onSubmit={handleCreateNotebook}
            className={`w-full max-w-sm pixel-box p-5 space-y-4 ${t.dropdown}`}
          >
            <div className="flex items-center justify-between border-b-2 pb-2.5 border-stone-500/40">
              <div className="flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-emerald-500" />
                <h2 className="font-pixel-ui text-sm font-bold">NEW NOTEBOOK CONTEXT</h2>
              </div>
              <button
                type="button"
                onClick={() => setNewNbModalOpen(false)}
                className={`p-1 border ${t.surface}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="font-pixel-ui text-[10px] text-emerald-500">
                NOTEBOOK SUBJECT / TITLE
              </label>
              <input
                type="text"
                autoFocus
                value={newNbName}
                onChange={(e) => setNewNbName(e.target.value)}
                placeholder="e.g., GEOPHYSICS_SEM4"
                className={`w-full border-2 px-3 py-2 text-xs focus:outline-none ${t.input} ${
                  darkMode ? 'border-zinc-600' : 'border-stone-500'
                }`}
              />
              <p className={`text-[11px] ${t.muted}`}>
                Creates an isolated PDF library, vector index, chat log, and notes board.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewNbModalOpen(false)}
                className={`px-3 py-1.5 font-pixel-ui text-xs border cursor-pointer ${t.surface}`}
              >
                CANCEL
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-pixel-ui text-xs pixel-btn cursor-pointer"
              >
                CREATE
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 16-BIT SETTINGS MODAL */}
      {settingsOpen && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4 animate-pixel-pop">
          <div className={`w-full max-w-md pixel-box p-6 space-y-5 ${t.dropdown}`}>
            <div className="flex items-center justify-between border-b-2 pb-3 border-stone-500/40">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-emerald-600" />
                <h2 className="font-pixel-ui text-sm font-bold">SYSTEM CONFIG</h2>
              </div>
              <button
                onClick={() => {
                  sfx.playClick();
                  setSettingsOpen(false);
                }}
                className={`p-1 border ${t.surface}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="font-pixel-ui text-[11px] text-emerald-600">
                ACTIVE MODEL
              </label>
              <select
                value={selectedModel}
                onChange={(e) => {
                  sfx.playToggle();
                  setSelectedModel(e.target.value);
                }}
                className={`w-full border-2 px-3 py-2 text-xs focus:outline-none ${t.surface}`}
              >
                {(installedModels.length ? installedModels : models).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name || m.id}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between font-pixel-ui text-[11px]">
                <span className="text-emerald-600">TEMPERATURE</span>
                <span>{temperature}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            <div className="pt-3 border-t-2 border-stone-500/40 flex items-center justify-between">
              <button
                onClick={() => {
                  sfx.playClick();
                  updateNotebook(activeNotebook.id, (nb) => {
                    const freshId = `c_${Date.now()}`;
                    return {
                      ...nb,
                      activeChatId: freshId,
                      chats: [{ id: freshId, title: 'QUEST_01: EXAM PREP', messages: [NOTEBOOK_WELCOME_MSG] }],
                    };
                  });
                  setSettingsOpen(false);
                }}
                className="font-pixel-ui text-[11px] text-rose-600 hover:underline cursor-pointer"
              >
                WIPE NOTEBOOK LOGS
              </button>
              <button
                onClick={() => {
                  sfx.playSuccess();
                  setSettingsOpen(false);
                }}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white font-pixel-ui text-xs pixel-btn cursor-pointer"
              >
                SAVE & EXIT
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}