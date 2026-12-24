import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Film,
  Mic,
  Pause,
  Play,
  Square,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useLibraryStore } from '@/store/libraryStore';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { VoiceNote } from '@/types/models';
import { formatDuration, generateId } from '@/utils/format';

export const VideoNotesPanel: React.FC = () => {
  const videos = useLibraryStore((s) => s.videos);
  const updateVideo = useLibraryStore((s) => s.updateVideo);
  const addVoiceNote = useLibraryStore((s) => s.addVoiceNote);
  const removeVoiceNote = useLibraryStore((s) => s.removeVoiceNote);

  const activeStudyTarget = useProjectStore((s) => s.activeStudyTarget);
  const selectedItemId = useProjectStore((s) => s.selectedItemId);
  const items = useProjectStore((s) => s.items);
  const showToast = useUIStore((s) => s.showToast);

  const [selectedVideoId, setSelectedVideoId] = useState<string>('');
  const [noteDraft, setNoteDraft] = useState('');
  const [savedIndicator, setSavedIndicator] = useState(false);

  // Audio recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);

  // Audio playback state
  const [playingNoteId, setPlayingNoteId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Auto-follow the active Study clip or selected Board card
  useEffect(() => {
    if (activeStudyTarget?.videoId) {
      setSelectedVideoId(activeStudyTarget.videoId);
      return;
    }
    if (selectedItemId) {
      const card = items.find((i) => i.id === selectedItemId);
      if (card?.videoId) {
        setSelectedVideoId(card.videoId);
        return;
      }
    }
    if (!selectedVideoId && videos.length > 0) {
      setSelectedVideoId(videos[0].id);
    }
  }, [activeStudyTarget?.videoId, selectedItemId, items, videos.length]);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === selectedVideoId) ?? videos[0] ?? null,
    [videos, selectedVideoId]
  );

  // Load note draft when switching videos
  useEffect(() => {
    setNoteDraft(activeVideo?.notes ?? '');
    setSavedIndicator(false);
  }, [activeVideo?.id]);

  // Debounced auto-save for written notes
  useEffect(() => {
    if (!activeVideo) return;
    if (noteDraft === (activeVideo.notes ?? '')) return;

    const timer = setTimeout(() => {
      updateVideo(activeVideo.id, { notes: noteDraft }).then(() => {
        setSavedIndicator(true);
        setTimeout(() => setSavedIndicator(false), 1500);
      });
    }, 450);

    return () => clearTimeout(timer);
  }, [noteDraft, activeVideo?.id]);

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) return;
    const timer = setInterval(() => {
      setRecordSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
    }, 250);
    return () => clearInterval(timer);
  }, [isRecording]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleStartRecording = async () => {
    if (!activeVideo) return;
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recordStartRef.current = Date.now();
      setRecordSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000)
        );
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const arrayBuf = await blob.arrayBuffer();
        const noteId = generateId('vnote');
        const savedPath = await window.anilyzeAPI.saveVoiceNote(
          noteId,
          new Uint8Array(arrayBuf)
        );
        if (savedPath) {
          const count = (activeVideo.voiceNotes?.length ?? 0) + 1;
          const voiceNote: VoiceNote = {
            id: noteId,
            title: `Voice Note #${count}`,
            filePath: savedPath,
            durationSec,
            createdAt: Date.now(),
          };
          await addVoiceNote(activeVideo.id, voiceNote);
          showToast('Voice note saved', 'success');
        } else {
          showToast('Failed to save voice note', 'error');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setMicError('Microphone access denied or no microphone detected.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleTogglePlayNote = (note: VoiceNote) => {
    if (playingNoteId === note.id) {
      audioRef.current?.pause();
      setPlayingNoteId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(window.anilyzeAPI.getMediaUrl(note.filePath));
    audio.onended = () => setPlayingNoteId(null);
    audio.onerror = () => {
      setPlayingNoteId(null);
      showToast('Could not play voice note', 'error');
    };
    audioRef.current = audio;
    audio
      .play()
      .then(() => setPlayingNoteId(note.id))
      .catch(() => setPlayingNoteId(null));
  };

  if (videos.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-5 py-10 text-studio-dim">
        <StickyNote className="w-8 h-8 mb-2 opacity-40" />
        <p className="text-xs font-medium text-studio-muted">
          No videos in Library yet
        </p>
        <p className="text-[11px] mt-1">
          Import a video first, then jot down breakdown notes or record voice memos here.
        </p>
      </div>
    );
  }

  const voiceNotes = activeVideo?.voiceNotes ?? [];

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Video Picker */}
      <div className="p-2.5 border-b border-studio-border space-y-1.5">
        <label className="block text-[10px] font-semibold uppercase tracking-wider text-studio-dim">
          Notes For Video
        </label>
        <div className="flex items-center gap-1.5 bg-studio-bg border border-studio-border rounded px-2 py-1">
          <Film className="w-3.5 h-3.5 text-studio-accent shrink-0" />
          <select
            value={activeVideo?.id || ''}
            onChange={(e) => setSelectedVideoId(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-xs text-studio-text outline-none cursor-pointer truncate"
          >
            {videos.map((v) => (
              <option key={v.id} value={v.id} className="bg-studio-panel">
                {v.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Written Breakdown Notes */}
      <div className="p-2.5 border-b border-studio-border flex-1 min-h-[140px] flex flex-col">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-studio-dim">
            Written Notes
          </span>
          {savedIndicator && (
            <span className="text-[10px] text-emerald-400 font-medium">
              Saved
            </span>
          )}
        </div>
        <textarea
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="Write timing, spacing, arc, silhouette, or acting observations for this clip..."
          className="flex-1 w-full resize-none bg-studio-bg border border-studio-border focus:border-studio-accent rounded-md p-2 text-xs text-studio-text placeholder:text-studio-dim outline-none leading-relaxed"
        />
      </div>

      {/* Audio Voice Memos Section */}
      <div className="p-2.5 flex flex-col gap-2 max-h-[45%] overflow-hidden">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-studio-dim">
            Audio Notes ({voiceNotes.length})
          </span>
          {isRecording ? (
            <button
              onClick={handleStopRecording}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-red-600 hover:bg-red-500 text-white animate-pulse transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop ({formatDuration(recordSec)})</span>
            </button>
          ) : (
            <button
              onClick={handleStartRecording}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium bg-studio-accent hover:bg-studio-accentHover text-studio-bg transition-colors"
            >
              <Mic className="w-3 h-3" />
              <span>Record Audio</span>
            </button>
          )}
        </div>

        {micError && (
          <div className="text-[11px] text-red-300 bg-red-950/40 border border-red-500/40 rounded px-2 py-1.5">
            {micError}
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-1.5">
          {voiceNotes.length === 0 ? (
            <div className="text-[11px] text-studio-dim text-center py-4">
              Click <strong>Record Audio</strong> to capture quick spoken notes while studying.
            </div>
          ) : (
            voiceNotes.map((note) => {
              const isPlaying = playingNoteId === note.id;
              return (
                <div
                  key={note.id}
                  className="group flex items-center gap-2 px-2 py-1.5 rounded-md bg-studio-panel border border-studio-border text-xs"
                >
                  <button
                    onClick={() => handleTogglePlayNote(note)}
                    className={`p-1.5 rounded-full shrink-0 transition-colors ${
                      isPlaying
                        ? 'bg-studio-accent text-studio-bg'
                        : 'bg-studio-elevated hover:bg-studio-hover text-studio-text'
                    }`}
                  >
                    {isPlaying ? (
                      <Pause className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-studio-text truncate">
                      {note.title}
                    </div>
                    <div className="text-[10px] font-mono text-studio-dim">
                      {formatDuration(note.durationSec)} •{' '}
                      {new Date(note.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      if (playingNoteId === note.id) {
                        audioRef.current?.pause();
                        setPlayingNoteId(null);
                      }
                      if (activeVideo) removeVoiceNote(activeVideo.id, note.id);
                    }}
                    title="Delete Voice Note"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/20 text-studio-dim hover:text-red-400 transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
