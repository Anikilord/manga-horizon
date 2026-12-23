
"use client";

import { useEffect, useState, type DragEvent } from "react";
import JSZip from "jszip";
import {
  saveDraft as saveDraftToStorage,
  loadDraft,
  deleteDraft,
  type StoredDraft,
} from "./storage";

type MangaPage = {
  id: string;
  name: string;
  url: string;
  rotation: number;
};

type SeriesRecord = {
  id: string;
  title: string;
  description: string | null;
  genres: string[] | null;
  language: string | null;
  series_status: string | null;
  status: string | null;
  reading_direction: string | null;
  cover_path?: string | null;
};

type ChapterRecord = {
  id: string;
  series_id: string;
  chapter_number: string;
  title?: string | null;
  description?: string | null;
  status?: string | null;
};

type Section =
  | "overview"
  | "series"
  | "chapters"
  | "editor"
  | "schedule"
  | "collaborators"
  | "feedback"
  | "analytics"
  | "history"
  | "settings";

const imageExtensions = /\.(png|jpe?g|webp|gif)$/i;
const zipExtension = /\.zip$/i;
const pageDragType = "application/x-manga-horizon-page";
const DRAFT_ID = "the-pearl-of-wishes-draft";

const navigation: { id: Section; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "series", label: "My Series", icon: "▤" },
  { id: "chapters", label: "Chapter Manager", icon: "▣" },
  { id: "editor", label: "Page Editor", icon: "▧" },
  { id: "schedule", label: "Publishing Schedule", icon: "▦" },
  { id: "collaborators", label: "Collaborators", icon: "♧" },
  { id: "feedback", label: "Reader Feedback", icon: "▱" },
  { id: "analytics", label: "Analytics", icon: "↗" },
  { id: "history", label: "Version History", icon: "◷" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

function sortPages(pages: MangaPage[]) {
  return [...pages].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, {
      numeric: true,
      sensitivity: "base",
    })
  );
}

export default function CreatorUpload() {
  const [section, setSection] = useState<Section>("overview");

  function changeSection(nextSection: Section, nextChapterId?: string | null) {
    setSection(nextSection);
    const params = new URLSearchParams(window.location.search);
    params.set("section", nextSection);
    if (nextChapterId) {
      params.set("chapterId", nextChapterId);
    } else if (nextSection !== "editor") {
      params.delete("chapterId");
    } else {
      params.delete("chapterId");
    }
    const query = params.toString();
    window.history.replaceState({}, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }
useEffect(() => {
  const params = new URLSearchParams(window.location.search);
  const requestedSection = params.get("section");

  const validSections: Section[] = [
    "overview",
    "series",
    "chapters",
    "editor",
    "schedule",
    "collaborators",
    "feedback",
    "analytics",
    "history",
    "settings",
  ];

  if (
    requestedSection &&
    validSections.includes(requestedSection as Section)
  ) {
    setSection(requestedSection as Section);
  }
}, []);
  const [title, setTitle] = useState("The Pearl of Wishes");
  const [description, setDescription] = useState(
    "An original manga by Ashomir."
  );
  const [chapter, setChapter] = useState("Chapter 01");
  const [genre, setGenre] = useState("Fantasy, Mystery, Drama, Adventure");
  const [language, setLanguage] = useState("English");
  const [readingDirection, setReadingDirection] = useState("Right to Left");
  const [status, setStatus] = useState("Ongoing");
  const [publicationStatus, setPublicationStatus] = useState("draft");
  const [seriesId, setSeriesId] = useState<string | null>(null);
  const [seriesList, setSeriesList] = useState<SeriesRecord[]>([]);
  const [chapters, setChapters] = useState<ChapterRecord[]>([]);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [chapterSaving, setChapterSaving] = useState(false);
  const [publicationSaving, setPublicationSaving] = useState(false);
  const [pagesUploading, setPagesUploading] = useState(false);
  const [seriesLoading, setSeriesLoading] = useState(true);
  const [seriesSaving, setSeriesSaving] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [seriesDeleting, setSeriesDeleting] = useState(false);
  const [pages, setPages] = useState<MangaPage[]>([]);
  const [cover, setCover] = useState("");
  const [coverName, setCoverName] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);

  useEffect(() => {
    if (!draftSaved) return;

    const timeout = window.setTimeout(() => {
      setDraftSaved(false);
    }, 3000);

    return () => window.clearTimeout(timeout);
  }, [draftSaved]);
  const [warning, setWarning] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("18:00");
  const [collaboratorEmail, setCollaboratorEmail] = useState("");
  const [activeTab, setActiveTab] = useState("Details");

  useEffect(() => {
    let cancelled = false;

    async function loadSeries() {
      try {
        const response = await fetch("/api/series", { cache: "no-store" });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Could not load series.");
        }

        const savedSeries: SeriesRecord[] = Array.isArray(result.series)
          ? result.series
          : [];

        if (cancelled) return;

        setSeriesList(savedSeries);

        if (savedSeries.length > 0) {
          const firstSeries = savedSeries[0];
          setSeriesId(firstSeries.id);
          setTitle(firstSeries.title || "");
          setDescription(firstSeries.description || "");
          setGenre(Array.isArray(firstSeries.genres) ? firstSeries.genres.join(", ") : "");
          setLanguage(firstSeries.language || "English");
          setStatus(firstSeries.series_status || "Ongoing");
          setPublicationStatus(firstSeries.status || "draft");
          setReadingDirection(firstSeries.reading_direction === "ltr" ? "Left to Right" : "Right to Left");

          if (firstSeries.cover_path) {
            const coverResponse = await fetch(
              `/api/series/cover?seriesId=${encodeURIComponent(firstSeries.id)}`,
              { cache: "no-store" }
            );
            const coverResult = await coverResponse.json();

            if (coverResponse.ok && coverResult.url && !cancelled) {
              setCover(coverResult.url);
              setCoverName("Saved online cover");
            }
          }
        } else {
          setSeriesId(null);
          setChapters([]);
          setChapterId(null);
        }
      } catch (error) {
        console.error("Could not load series:", error);
        if (!cancelled) {
          setMessage("Could not load your online series. You can try again.");
        }
      } finally {
        if (!cancelled) setSeriesLoading(false);
      }
    }

    loadSeries();

    return () => {
      cancelled = true;
    };
  }, []);

  async function selectSeries(selectedId: string) {
    const selected = seriesList.find((item) => item.id === selectedId);
    if (!selected) return;

    setMessage("");
    setSeriesId(selected.id);
    setTitle(selected.title || "");
    setDescription(selected.description || "");
    setGenre(Array.isArray(selected.genres) ? selected.genres.join(", ") : "");
    setLanguage(selected.language || "English");
    setStatus(selected.series_status || "Ongoing");
    setPublicationStatus(selected.status || "draft");
    setReadingDirection(selected.reading_direction === "ltr" ? "Left to Right" : "Right to Left");
    setChapterId(null);
    setChapters([]);
    setChapter("Chapter 01");
    setPages((current) => {
      current.forEach((page) => URL.revokeObjectURL(page.url));
      return [];
    });
    setPreviewIndex(null);

    if (cover) URL.revokeObjectURL(cover);
    setCover("");
    setCoverName("");

    if (selected.cover_path) {
      try {
        const response = await fetch(
          `/api/series/cover?seriesId=${encodeURIComponent(selected.id)}`,
          { cache: "no-store" }
        );
        const result = await response.json();
        if (response.ok && result.url) {
          setCover(result.url);
          setCoverName("Saved online cover");
        }
      } catch (error) {
        console.error("Could not load series cover:", error);
      }
    }
  }

  function startNewSeries() {
    setSeriesId(null);
    setTitle("");
    setDescription("");
    setGenre("");
    setLanguage("English");
    setStatus("Ongoing");
    setPublicationStatus("draft");
    setReadingDirection("Right to Left");
    setChapter("Chapter 01");
    setChapterId(null);
    setChapters([]);
    setPages((current) => {
      current.forEach((page) => URL.revokeObjectURL(page.url));
      return [];
    });
    setPreviewIndex(null);
    if (cover) URL.revokeObjectURL(cover);
    setCover("");
    setCoverName("");
    setMessage("New series workspace. Add the details and save it online.");
    changeSection("series");
  }


  useEffect(() => {
    if (!seriesId) return;
    let cancelled = false;

    async function loadChapters() {
      setChaptersLoading(true);
      try {
        const response = await fetch(
          `/api/chapters?seriesId=${encodeURIComponent(seriesId!)}`,
          { cache: "no-store" }
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load chapters.");
        if (!cancelled) {
          const loaded = Array.isArray(result.chapters) ? result.chapters : [];
          setChapters(loaded);
          const requestedChapterId = new URLSearchParams(window.location.search).get("chapterId");
          const selectedChapter =
            loaded.find((item: ChapterRecord) => item.id === requestedChapterId) || loaded[0];
          if (selectedChapter) {
            setChapterId(selectedChapter.id);
            setChapter(selectedChapter.chapter_number);
          } else {
            setChapterId(null);
          }
        }
      } catch (error) {
        console.error("Could not load chapters:", error);
        if (!cancelled) setMessage(error instanceof Error ? error.message : "Could not load chapters.");
      } finally {
        if (!cancelled) setChaptersLoading(false);
      }
    }

    loadChapters();
    return () => { cancelled = true; };
  }, [seriesId]);

  async function createChapter() {
    if (!seriesId) {
      setMessage("Save your series online before creating a chapter.");
      changeSection("series");
      return;
    }
    if (!chapter.trim()) {
      setMessage("Enter a chapter number or name first.");
      return;
    }
    setChapterSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seriesId, chapterNumber: chapter.trim(), title: "", description: "" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create chapter.");
      setChapters((current) => [...current, result.chapter]);
      setChapterId(result.chapter.id);
      setMessage("Chapter created online. You can now upload its pages.");
      changeSection("editor", result.chapter.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not create chapter.");
    } finally {
      setChapterSaving(false);
    }
  }

  async function loadChapterPages(targetChapterId: string) {
    const response = await fetch(
      `/api/chapters/pages?chapterId=${encodeURIComponent(targetChapterId)}`,
      { cache: "no-store" }
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load chapter pages.");
    const loadedPages: MangaPage[] = (result.pages || []).filter((page: { url: string | null }) => page.url).map(
      (page: { id: string; page_number: number; url: string }) => ({
        id: page.id,
        name: `Page ${page.page_number}`,
        url: page.url,
        rotation: 0,
      })
    );
    setPages(loadedPages);
  }

  useEffect(() => {
    if (section !== "editor" || !chapterId) return;
    let cancelled = false;

    async function restoreOnlinePages() {
      try {
        const response = await fetch(
          `/api/chapters/pages?chapterId=${encodeURIComponent(chapterId!)}`,
          { cache: "no-store" }
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load chapter pages.");
        if (cancelled) return;
        const loadedPages: MangaPage[] = (result.pages || [])
          .filter((page: { url: string | null }) => page.url)
          .map((page: { id: string; page_number: number; url: string }) => ({
            id: page.id,
            name: `Page ${page.page_number}`,
            url: page.url,
            rotation: 0,
          }));
        setPages((current) => {
          current.forEach((page) => URL.revokeObjectURL(page.url));
          return loadedPages;
        });
      } catch (error) {
        if (!cancelled) {
          setMessage(error instanceof Error ? error.message : "Could not load chapter pages.");
        }
      }
    }

    restoreOnlinePages();
    return () => { cancelled = true; };
  }, [section, chapterId]);

  async function uploadPagesOnline() {
    if (!chapterId) {
      setMessage("Create or select a chapter before uploading pages.");
      return;
    }
    if (!pages.length) {
      setMessage("Add page images before uploading.");
      return;
    }
    setPagesUploading(true);
    setMessage("");
    try {
      const formData = new FormData();
      formData.append("chapterId", chapterId);
      for (const page of pages) {
        const blob = await fetch(page.url).then((response) => response.blob());
        const extension = page.name.split(".").pop()?.toLowerCase() || "jpg";
        const type = blob.type || (extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : extension === "gif" ? "image/gif" : "image/jpeg");
        formData.append("files", new File([blob], page.name, { type }));
      }
      const response = await fetch("/api/chapters/pages", { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not upload pages.");
      await loadChapterPages(chapterId);
      setMessage(`${result.pages?.length || pages.length} page(s) uploaded and saved online.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not upload pages.");
    } finally {
      setPagesUploading(false);
    }
  }

  async function updateChapterPublication(
    targetChapterId: string,
    action: "publish" | "unpublish"
  ) {
    setPublicationSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/chapters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterId: targetChapterId, action }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not update chapter publication.");
      }

      setChapters((current) =>
        current.map((item) =>
          item.id === targetChapterId ? result.chapter : item
        )
      );

      setMessage(result.message || "Chapter publication status updated.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not update chapter publication."
      );
    } finally {
      setPublicationSaving(false);
    }
  }

  async function saveSeries() {
    if (!title.trim()) {
      setMessage("Please enter a manga title before saving.");
      return;
    }

    setSeriesSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/series", {
        method: seriesId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: seriesId,
          title: title.trim(),
          description: description.trim(),
          genres: genre.split(",").map((item) => item.trim()).filter(Boolean),
          language,
          series_status: status,
          status: publicationStatus,
          reading_direction: readingDirection === "Left to Right" ? "ltr" : "rtl",
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not save series.");
      }

      if (result.series?.id) {
        setSeriesId(result.series.id);
        setSeriesList((current) => {
          const exists = current.some((item) => item.id === result.series.id);
          const updated = exists
            ? current.map((item) => item.id === result.series.id ? result.series : item)
            : [result.series, ...current];
          return updated as SeriesRecord[];
        });
      }
      setMessage("Series saved online successfully.");
    } catch (error) {
      console.error("Could not save series:", error);
      setMessage(error instanceof Error ? error.message : "Could not save series.");
    } finally {
      setSeriesSaving(false);
    }
  }

  async function deleteSeries() {
    if (!seriesId) return;

    setSeriesDeleting(true);
    setMessage("");

    try {
      const response = await fetch("/api/series", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: seriesId }),
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not delete project.");
      }

      const remainingSeries = seriesList.filter((item) => item.id !== seriesId);
      setSeriesList(remainingSeries);
      setDeleteConfirmOpen(false);
      setChapters([]);
      setChapterId(null);
      setChapter("Chapter 01");
      setPages((current) => {
        current.forEach((page) => URL.revokeObjectURL(page.url));
        return [];
      });
      setPreviewIndex(null);
      if (cover) URL.revokeObjectURL(cover);
      setCover("");
      setCoverName("");

      if (remainingSeries.length > 0) {
        const nextSeries = remainingSeries[0];
        setSeriesId(null);
        setMessage(`“${title}” was deleted. Loading another project...`);
        await selectSeries(nextSeries.id);
        setMessage(`“${title}” was deleted successfully.`);
      } else {
        setSeriesId(null);
        setTitle("");
        setDescription("");
        setGenre("");
        setLanguage("English");
        setStatus("Ongoing");
        setPublicationStatus("draft");
        setReadingDirection("Right to Left");
        setMessage("Project deleted successfully. You can create a new series anytime.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete project.");
    } finally {
      setSeriesDeleting(false);
    }
  }

  function clearPages() {
    pages.forEach((page) => URL.revokeObjectURL(page.url));
    setPages([]);
    setPreviewIndex(null);
    setMessage("All pages removed.");
  }

  function addImages(files: File[]) {
    const images = files
      .filter((file) => imageExtensions.test(file.name))
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        })
      );

    const newPages = images.map((file, index) => ({
      id: `${crypto.randomUUID()}-${index}`,
      name: file.name,
      url: URL.createObjectURL(file),
      rotation: 0,
    }));

    setPages((current) => sortPages([...current, ...newPages]));
    return newPages.length;
  }

  async function addZip(file: File) {
    const zip = await JSZip.loadAsync(file);

    const imageFiles = Object.values(zip.files)
      .filter((entry) => !entry.dir && imageExtensions.test(entry.name))
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        })
      );

    const newPages: MangaPage[] = [];

    for (let i = 0; i < imageFiles.length; i++) {
      const entry = imageFiles[i];
      const blob = await entry.async("blob");
      const extension = entry.name.split(".").pop()?.toLowerCase();

      const mime =
        extension === "png"
          ? "image/png"
          : extension === "webp"
            ? "image/webp"
            : extension === "gif"
              ? "image/gif"
              : "image/jpeg";

      const typedBlob = blob.type.startsWith("image/")
        ? blob
        : new Blob([blob], { type: mime });

      newPages.push({
        id: `${crypto.randomUUID()}-${i}`,
        name: entry.name.split("/").pop() || entry.name,
        url: URL.createObjectURL(typedBlob),
        rotation: 0,
      });
    }

    setPages((current) => sortPages([...current, ...newPages]));
    return newPages.length;
  }

  async function handleFiles(files: File[]) {
    if (!files.length) return;

    setLoading(true);
    setMessage("");

    try {
      const images = files.filter((file) =>
        imageExtensions.test(file.name)
      );
      const archives = files.filter((file) =>
        zipExtension.test(file.name)
      );

      let total = addImages(images);

      for (const archive of archives) {
        total += await addZip(archive);
      }

      setMessage(
        total
          ? `${total} page${total === 1 ? "" : "s"} added successfully.`
          : "No supported images or ZIP archives found."
      );
    } catch {
      setMessage("Something went wrong while reading the selected files.");
    } finally {
      setLoading(false);
    }
  }

  function removePage(id: string) {
    const page = pages.find((item) => item.id === id);
    if (page) URL.revokeObjectURL(page.url);

    setPages((current) => {
      const updated = current.filter((item) => item.id !== id);

      setPreviewIndex((index) => {
        if (index === null || updated.length === 0) return null;
        return Math.min(index, updated.length - 1);
      });

      return updated;
    });
  }

  function movePage(fromId: string, toId: string) {
    setPages((current) => {
      const from = current.findIndex((p) => p.id === fromId);
      const to = current.findIndex((p) => p.id === toId);

      if (from < 0 || to < 0 || from === to) return current;

      const updated = [...current];
      const [moved] = updated.splice(from, 1);
      updated.splice(to, 0, moved);
      return updated;
    });
  }

  function rotatePage(id: string) {
    setPages((current) =>
      current.map((page) =>
        page.id === id
          ? { ...page, rotation: (page.rotation + 90) % 360 }
          : page
      )
    );
  }

  function handleDrop(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.types.includes(pageDragType)) return;

    const files = Array.from(e.dataTransfer.files);
    if (files.length) handleFiles(files);
  }

  function closePreview() {
    setPreviewIndex(null);
  }

  function changePreview(direction: number) {
    setPreviewIndex((current) => {
      if (current === null || pages.length === 0) return current;
      return (current + direction + pages.length) % pages.length;
    });
  }

  useEffect(() => {
    if (previewIndex === null) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closePreview();
      if (e.key === "ArrowLeft") changePreview(-1);
      if (e.key === "ArrowRight") changePreview(1);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewIndex, pages.length]);

useEffect(() => {
  // Online series data takes priority over the old local Pearl draft.
  // Restore the local draft only when the account has no saved series.
  if (seriesLoading || seriesId) return;

  let cancelled = false;

  async function restoreDraft() {
    try {
      const draft = await loadDraft(DRAFT_ID);

      if (!draft || cancelled) return;

      setTitle(draft.title);
      setDescription(draft.description);
      setChapter(draft.chapter);
      setGenre(draft.genre);
      setLanguage(draft.language);
      setReadingDirection(draft.readingDirection);
      setStatus(draft.status);

      const restoredPages = draft.pages.map((page) => {
        const { blob, ...pageData } = page;

        return {
          ...pageData,
          url: URL.createObjectURL(blob),
        };
      });

      setPages(restoredPages);

      if (draft.coverBlob) {
        setCover(URL.createObjectURL(draft.coverBlob));
        setCoverName(draft.coverName);
      }

      setDraftSaved(true);
      setMessage("Your saved draft has been restored.");
    } catch (error) {
      console.error("Could not restore draft:", error);
      setMessage("Could not restore your saved draft.");
    }
  }

  restoreDraft();

  return () => {
    cancelled = true;
  };
}, [seriesLoading, seriesId]);


  useEffect(() => {
    return () => {
      pages.forEach((page) => URL.revokeObjectURL(page.url));
      if (cover) URL.revokeObjectURL(cover);
    };
  }, []);

  async function saveDraft() {
    try {
      const storedPages = await Promise.all(
        pages.map(async (page) => ({
          id: page.id,
          name: page.name,
          blob: await fetch(page.url).then((response) => response.blob()),
          rotation: page.rotation,
        }))
      );

      const coverBlob = cover
        ? await fetch(cover).then((response) => response.blob())
        : null;

      const draft: StoredDraft = {
        id: DRAFT_ID,
        title,
        description,
        chapter,
        genre,
        language,
        readingDirection,
        status,
        pages: storedPages,
        coverBlob,
        coverName,
        updatedAt: new Date().toISOString(),
      };

      await saveDraftToStorage(draft);

      setDraftSaved(true);
      setMessage("Draft saved on this device.");
    } catch (error) {
      console.error("Could not save draft:", error);
      setMessage("Could not save draft. Check available browser storage.");
    }
  }

  async function removeSavedDraft() {
    const confirmed = window.confirm(
      "Delete the saved draft from this device? This cannot be undone."
    );

    if (!confirmed) return;

    try {
      await deleteDraft(DRAFT_ID);
      setDraftSaved(false);
      setMessage("Saved draft deleted from this device.");
    } catch (error) {
      console.error("Could not delete draft:", error);
      setMessage("Could not delete the saved draft.");
    }
  }

  async function handleCover(file?: File) {
    if (!file) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setMessage("Please choose a JPG, PNG or WebP image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("The cover must be 5 MB or smaller.");
      return;
    }

    if (!seriesId) {
      setMessage("Save your series online before uploading its cover.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("seriesId", seriesId);

      const response = await fetch("/api/series/cover", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not upload cover.");
      }

      if (cover) URL.revokeObjectURL(cover);
      setCover(result.url);
      setCoverName(file.name);
      setMessage("Series cover uploaded and saved online successfully.");
    } catch (error) {
      console.error("Could not upload cover:", error);
      setMessage(error instanceof Error ? error.message : "Could not upload cover.");
    } finally {
      setLoading(false);
    }
  }

  const cardClass =
    "rounded-2xl border border-white/10 bg-white/[0.03] p-5";
  const inputClass =
    "w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none focus:border-violet-500";
  const buttonClass =
    "rounded-xl bg-violet-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-violet-500";
  const mutedButton =
    "rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-zinc-300 transition hover:bg-white/10";

  function StatCard({
    label,
    value,
    note,
  }: {
    label: string;
    value: string;
    note: string;
  }) {
    return (
      <div className={cardClass}>
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
          {label}
        </p>
        <p className="mt-3 text-3xl font-black text-white">{value}</p>
        <p className="mt-2 text-xs text-zinc-500">{note}</p>
      </div>
    );
  }

  function Placeholder({
    title,
    description,
  }: {
    title: string;
    description: string;
  }) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
        <p className="text-3xl text-violet-400">✦</p>
        <h3 className="mt-4 text-lg font-bold text-white">{title}</h3>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-zinc-400">
          {description}
        </p>
        <span className="mt-5 inline-block rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs text-violet-300">
          Planned for a future update
        </span>
      </div>
    );
  }

  return (
    <main
      className="min-h-screen bg-[#09090b] text-zinc-100"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setIsDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090b]/95 backdrop-blur">
        <div className="flex items-center justify-between px-5 py-4 lg:px-8">
          <a href="/" className="text-xl font-black tracking-tight">
            MANGA<span className="text-violet-500">.</span>HORIZON
          </a>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-zinc-500 sm:block">
              Creator workspace
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-600 font-bold">
              A
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1600px] flex-col lg:flex-row">
        <aside className="w-full shrink-0 border-b border-white/10 p-4 lg:min-h-[calc(100vh-65px)] lg:w-64 lg:border-b-0 lg:border-r lg:p-5">
          <p className="mb-4 px-3 text-[10px] font-bold tracking-[0.25em] text-zinc-500">
            CREATOR MENU
          </p>

          <nav className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-1">
            {navigation.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => changeSection(item.id)}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-semibold transition ${
                  section === item.id
                    ? "bg-violet-600/15 text-violet-300"
                    : "text-zinc-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span className="w-5 text-center text-lg">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </nav>

          <div className="mt-8 hidden rounded-xl border border-white/10 bg-white/[0.03] p-4 lg:block">
            <p className="text-xs font-bold text-white">Creator Account</p>
            <p className="mt-1 text-sm text-violet-300">Ashomir</p>
            <p className="mt-3 text-[10px] leading-5 text-zinc-500">
              Your creator workspace for managing manga and chapters.
            </p>
          </div>

          <a
            href="/"
            className="mt-6 hidden px-3 text-xs text-zinc-500 hover:text-white lg:block"
          >
            ← Back to website
          </a>
        </aside>

        <section className="min-w-0 flex-1 p-5 sm:p-8">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold tracking-[0.3em] text-violet-400">
                MANGA HORIZON / CREATOR
              </p>
              <h1 className="mt-2 text-3xl font-black">
                {navigation.find((item) => item.id === section)?.label}
              </h1>
              <p className="mt-2 text-sm text-zinc-500">
                Manage your manga projects and publishing workflow.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={startNewSeries} className={buttonClass}>
                + New Series
              </button>
              <button type="button" onClick={saveDraft} className={mutedButton}>
                {draftSaved ? "✓ Draft saved locally" : "Save Draft"}
              </button>
            </div>
          </div>

          {message && (
            <div className="mb-6 rounded-xl border border-violet-500/20 bg-violet-500/10 p-4 text-sm text-violet-300">
              {message}
            </div>
          )}

          {section === "overview" && (
            <div className="space-y-7">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="My Series" value={String(seriesList.length)} note="Your creator projects" />
                <StatCard label="Uploaded Pages" value={String(pages.length)} note="Pages in this session" />
                <StatCard label="Chapters" value={String(chapters.length)} note="In the selected series" />
                <StatCard label="Publication" value={publicationStatus === "published" ? "Published" : "Draft"} note="Selected series status" />
              </div>

              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold tracking-widest text-violet-400">
                      YOUR FEATURED SERIES
                    </p>
                    <h2 className="mt-2 text-2xl font-black">{title}</h2>
                    <p className="mt-2 text-sm text-zinc-400">{description}</p>
                  </div>
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => changeSection("editor")}
                  >
                    Open Page Editor
                  </button>
                </div>
                <div className="mt-5 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-white/5 px-3 py-2 text-zinc-300">{status}</span>
                  <span className="rounded-full bg-white/5 px-3 py-2 text-zinc-300">Black & White</span>
                  <span className="rounded-full bg-white/5 px-3 py-2 text-zinc-300">{language}</span>
                </div>
              </div>

              <div className="grid gap-5 xl:grid-cols-2">
                <div className={cardClass}>
                  <h2 className="font-bold">Quick Actions</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <button className={mutedButton} onClick={() => changeSection("series")}>Edit Series</button>
                    <button className={mutedButton} onClick={() => changeSection("chapters")}>Manage Chapters</button>
                    <button className={mutedButton} onClick={() => changeSection("editor")}>Upload Pages</button>
                    <button className={mutedButton} onClick={() => changeSection("schedule")}>Publishing Schedule</button>
                  </div>
                </div>
                <div className={cardClass}>
                  <h2 className="font-bold">Workspace Status</h2>
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between"><span className="text-zinc-400">Series details</span><span className="text-emerald-400">Available</span></div>
                    <div className="flex justify-between"><span className="text-zinc-400">Page uploads</span><span className="text-emerald-400">Available</span></div>
                    <div className="flex justify-between"><span className="text-zinc-400">Online publishing</span><span className="text-amber-400">Not connected</span></div>
                    <div className="flex justify-between"><span className="text-zinc-400">Cloud storage</span><span className="text-amber-400">Not connected</span></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === "series" && (
            <div className="space-y-6">
              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">My Series</h2>
                    <p className="mt-1 text-xs text-zinc-500">
                      Select an existing project or start a new one.
                    </p>
                  </div>
                  <button type="button" className={buttonClass} onClick={startNewSeries}>
                    + New Series
                  </button>
                </div>

                {seriesLoading ? (
                  <p className="mt-4 text-sm text-zinc-500">Loading your series...</p>
                ) : seriesList.length > 0 ? (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {seriesList.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectSeries(item.id)}
                        className={`rounded-xl border p-4 text-left transition ${
                          seriesId === item.id
                            ? "border-violet-500/60 bg-violet-500/10"
                            : "border-white/10 bg-black/20 hover:border-white/25"
                        }`}
                      >
                        <span className="block truncate text-sm font-bold text-white">
                          {item.title}
                        </span>
                        <span className="mt-2 block text-xs text-zinc-500">
                          {item.status === "published" ? "Published" : "Draft"} · {item.series_status || "Ongoing"}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-zinc-500">
                    You have no series yet. Create your first manga project.
                  </p>
                )}
              </div>

              <div className={cardClass}>
                <h2 className="mb-5 text-lg font-bold">
                  {seriesId ? "Series Information" : "Create New Series"}
                </h2>
                <div className="grid gap-5 md:grid-cols-2">
                  <label className="text-xs text-zinc-400">
                    Manga Title
                    <input className={`${inputClass} mt-2`} value={title} onChange={(e) => setTitle(e.target.value)} />
                  </label>
                  <label className="text-xs text-zinc-400">
                    Language
                    <select className={`${inputClass} mt-2`} value={language} onChange={(e) => setLanguage(e.target.value)}>
                      <option>English</option><option>Bulgarian</option><option>Japanese</option><option>Korean</option>
                    </select>
                  </label>
                  <label className="text-xs text-zinc-400 md:col-span-2">
                    Description
                    <textarea className={`${inputClass} mt-2 min-h-28`} value={description} onChange={(e) => setDescription(e.target.value)} />
                  </label>
                  <label className="text-xs text-zinc-400">
                    Genres
                    <input className={`${inputClass} mt-2`} value={genre} onChange={(e) => setGenre(e.target.value)} />
                  </label>
                  <label className="text-xs text-zinc-400">
                    Series Status
                    <select className={`${inputClass} mt-2`} value={status} onChange={(e) => setStatus(e.target.value)}>
                      <option>Ongoing</option><option>Completed</option><option>Hiatus</option>
                    </select>
                  </label>
                  <label className="text-xs text-zinc-400">
                    Publication Status
                    <select
                      className={`${inputClass} mt-2`}
                      value={publicationStatus}
                      onChange={(e) => setPublicationStatus(e.target.value)}
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                    </select>
                  </label>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={saveSeries}
                    disabled={seriesSaving || seriesLoading}
                  >
                    {seriesSaving ? "Saving..." : seriesId ? "Save Changes Online" : "Create Series Online"}
                  </button>
                  {seriesId && (
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmOpen(true)}
                      disabled={seriesSaving || seriesDeleting}
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-bold text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Delete Project
                    </button>
                  )}
                  {seriesLoading && (
                    <span className="text-xs text-zinc-500">Loading your saved series...</span>
                  )}
                </div>
                <p className="mt-3 text-xs text-zinc-500">
                  Your series details are saved to your Manga Horizon account in Supabase.
                </p>
              </div>

              <div className={cardClass}>
                <h2 className="font-bold">Series Cover</h2>
                <div className="mt-4 flex flex-wrap items-center gap-5">
                  {cover ? (
                    <img src={cover} alt="Series cover" className="h-48 w-36 rounded-xl object-cover" />
                  ) : (
                    <div className="flex h-48 w-36 items-center justify-center rounded-xl border border-dashed border-white/20 text-xs text-zinc-500">
                      No cover
                    </div>
                  )}
                  <div>
                    <label className={buttonClass + " inline-block cursor-pointer"}>
                      Choose Cover
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleCover(e.target.files?.[0])} />
                    </label>
                    <p className="mt-3 text-xs text-zinc-500">{coverName || "Select an image for your series cover."}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === "chapters" && (
            <div className="space-y-5">
              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold">Chapter Manager</h2>
                    <p className="mt-1 text-xs text-zinc-500">{title}</p>
                  </div>
                  <button className={buttonClass} onClick={() => { setChapterId(null); setPages([]); setChapter(`Chapter ${String(chapters.length + 1).padStart(2, "0")}`); changeSection("editor", null); }}>+ New Chapter</button>
                </div>
                {chaptersLoading && <p className="mt-5 text-sm text-zinc-400">Loading chapters...</p>}
                {!chaptersLoading && chapters.length === 0 && (
                  <p className="mt-5 rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-zinc-500">No online chapters yet. Open Page Editor to create the first chapter.</p>
                )}
                <div className="mt-5 space-y-3">
                  {chapters.map((item) => (
                    <div key={item.id} className="rounded-xl border border-white/10 bg-black/20 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-bold">{item.chapter_number}{item.title ? ` — ${item.title}` : ""}</p>
                          <p className="mt-1 text-xs text-zinc-500">{item.status === "published" ? "Published" : "Draft"}</p>
                        </div>
                        <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-300">{item.status || "draft"}</span>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button className={mutedButton} onClick={() => { setChapterId(item.id); setChapter(item.chapter_number); changeSection("editor", item.id); }}>Open Chapter</button>
                        <button
                          type="button"
                          className={item.status === "published" ? mutedButton : buttonClass}
                          onClick={() =>
                            updateChapterPublication(
                              item.id,
                              item.status === "published" ? "unpublish" : "publish"
                            )
                          }
                          disabled={publicationSaving}
                        >
                          {publicationSaving
                            ? "Updating..."
                            : item.status === "published"
                              ? "Move to Draft"
                              : "Publish Chapter"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {section === "editor" && (
            <div className="space-y-6">
              <div className={cardClass}>
                <h2 className="text-lg font-bold">Chapter Information</h2>
                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  <label className="text-xs text-zinc-400">
                    Manga Title
                    <input className={`${inputClass} mt-2`} value={title} onChange={(e) => setTitle(e.target.value)} />
                  </label>
                  <label className="text-xs text-zinc-400">
                    Chapter Name
                    <input className={`${inputClass} mt-2`} value={chapter} onChange={(e) => setChapter(e.target.value)} />
                  </label>
                  <label className="text-xs text-zinc-400">
                    Reading Direction
                    <select className={`${inputClass} mt-2`} value={readingDirection} onChange={(e) => setReadingDirection(e.target.value)}>
                      <option>Right to Left</option><option>Left to Right</option>
                    </select>
                  </label>
                  <label className="text-xs text-zinc-400">
                    Content Warning
                    <select className={`${inputClass} mt-2`} value={warning} onChange={(e) => setWarning(e.target.value)}>
                      <option value="">No warning selected</option>
                      <option>Violence</option><option>Strong language</option><option>Suggestive themes</option><option>Other sensitive content</option>
                    </select>
                  </label>
                </div>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button type="button" className={buttonClass} onClick={createChapter} disabled={chapterSaving || !!chapterId}>
                    {chapterSaving ? "Creating..." : chapterId ? "Chapter Selected" : "Create Chapter Online"}
                  </button>
                  {chapterId && <span className="self-center text-xs text-emerald-400">This chapter is saved online.</span>}
                </div>
                {chapterId && (
                  <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-4">
                    <div className="mr-auto">
                      <p className="text-xs text-zinc-500">Publication status</p>
                      <p className={`mt-1 text-sm font-bold ${
                        chapters.find((item) => item.id === chapterId)?.status === "published"
                          ? "text-emerald-400"
                          : "text-amber-300"
                      }`}>
                        {chapters.find((item) => item.id === chapterId)?.status === "published"
                          ? "Published"
                          : "Draft"}
                      </p>
                    </div>
                    <button
                      type="button"
                      className={
                        chapters.find((item) => item.id === chapterId)?.status === "published"
                          ? mutedButton
                          : buttonClass
                      }
                      onClick={() =>
                        updateChapterPublication(
                          chapterId,
                          chapters.find((item) => item.id === chapterId)?.status === "published"
                            ? "unpublish"
                            : "publish"
                        )
                      }
                      disabled={publicationSaving || !chapters.some((item) => item.id === chapterId)}
                    >
                      {publicationSaving
                        ? "Updating..."
                        : chapters.find((item) => item.id === chapterId)?.status === "published"
                          ? "Move to Draft"
                          : "Publish Chapter"}
                    </button>
                  </div>
                )}
              </div>

              <div className={cardClass}>
                <h2 className="font-bold">Upload Pages</h2>
                <div className="mt-4 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 text-sm text-zinc-300">
                  Pages are automatically sorted by their file names. Recommended format: page-01.jpg, page-02.jpg, page-03.jpg.
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-violet-500/40 p-7 text-center hover:bg-violet-500/5">
                    <span className="text-3xl">📦</span>
                    <span className="mt-3 text-sm font-bold">Upload ZIP Archive</span>
                    <span className="mt-2 text-xs text-zinc-500">Select a ZIP containing your pages</span>
                    <input type="file" accept=".zip,application/zip" multiple className="hidden" onChange={(e) => { handleFiles(Array.from(e.target.files || [])); e.target.value = ""; }} />
                  </label>
                  <label className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-white/20 p-7 text-center hover:bg-white/5">
                    <span className="text-3xl">🖼️</span>
                    <span className="mt-3 text-sm font-bold">Upload Images</span>
                    <span className="mt-2 text-xs text-zinc-500">Select multiple image files</span>
                    <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { handleFiles(Array.from(e.target.files || [])); e.target.value = ""; }} />
                  </label>
                </div>
                <div className={`mt-4 rounded-xl border border-dashed p-7 text-center ${isDragging ? "border-violet-400 bg-violet-500/10" : "border-white/15 bg-black/20"}`}>
                  <p className="text-2xl">📂</p>
                  <p className="mt-2 text-sm font-bold">{isDragging ? "Drop your files here" : "Drag and drop files from your computer"}</p>
                  <p className="mt-1 text-xs text-zinc-500">Images and ZIP archives are supported.</p>
                </div>
                {loading && <p className="mt-4 text-sm text-violet-400">Processing files...</p>}
              </div>

              <div className={cardClass}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold">Page Editor</h2>
                    <p className="mt-1 text-xs text-zinc-500">{pages.length} pages selected</p>
                  </div>
                  {pages.length > 0 && <button className="text-xs text-red-400 hover:text-red-300" onClick={clearPages}>Remove All</button>}
                </div>

                {pages.length === 0 ? (
                  <div className="mt-5 rounded-xl border border-dashed border-white/10 py-12 text-center text-sm text-zinc-500">No pages uploaded yet.</div>
                ) : (
                  <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                    {pages.map((page, index) => (
                      <div
                        key={page.id}
                        onDragOver={(e) => {
                          if (e.dataTransfer.types.includes(pageDragType)) {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                          }
                        }}
                        onDrop={(e) => {
                          if (!e.dataTransfer.types.includes(pageDragType)) return;
                          e.preventDefault();
                          e.stopPropagation();
                          const fromId = e.dataTransfer.getData(pageDragType);
                          if (fromId) movePage(fromId, page.id);
                        }}
                        className="group relative overflow-hidden rounded-xl border border-white/10 bg-black"
                      >
                        <button
                          draggable
                          type="button"
                          onDragStart={(e) => {
                            e.dataTransfer.setData(pageDragType, page.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          className="absolute left-2 top-2 z-10 rounded-lg bg-black/90 px-3 py-2 text-xs text-white"
                        >
                          ⠿ Move
                        </button>
                        <button type="button" onClick={() => removePage(page.id)} className="absolute right-2 top-2 z-10 rounded-lg bg-black/90 px-2 py-2 text-xs text-red-400">Remove</button>
                        <button type="button" onClick={() => rotatePage(page.id)} className="absolute bottom-14 right-2 z-10 rounded-lg bg-black/90 px-2 py-2 text-xs text-white">↻</button>
                        <button type="button" onClick={() => setPreviewIndex(index)} className="block aspect-[3/4] w-full cursor-zoom-in overflow-hidden">
                          <img
                            src={page.url}
                            alt={page.name}
                            draggable={false}
                            className="h-full w-full object-contain"
                            style={{ transform: `rotate(${page.rotation}deg)` }}
                          />
                        </button>
                        <div className="p-3">
                          <p className="text-xs font-bold">Page {index + 1}</p>
                          <p className="mt-1 truncate text-[10px] text-zinc-500">{page.name}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className={cardClass}>
                <h2 className="font-bold">Chapter Preview & Submission</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button className={mutedButton} onClick={() => setPreviewIndex(pages.length ? 0 : null)} disabled={!pages.length}>Preview as Reader</button>
                  <button className={buttonClass} onClick={uploadPagesOnline} disabled={pagesUploading || !pages.length || !chapterId}>
                    {pagesUploading ? "Uploading pages..." : "Upload Pages Online"}
                  </button>
                  <button className={mutedButton} onClick={saveDraft}>Save Draft Locally</button>
                </div>
                <p className="mt-4 text-xs leading-5 text-zinc-500">
                  Uploading saves pages as a draft. Use Publish Chapter when the chapter is ready for readers.
                </p>
              </div>
            </div>
          )}

          {section === "schedule" && (
            <div className="space-y-5">
              <div className={cardClass}>
                <h2 className="font-bold">Publishing Schedule</h2>
                <p className="mt-2 text-sm text-zinc-400">Plan when your next chapter should be released.</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="text-xs text-zinc-400">Publication Date<input type="date" className={`${inputClass} mt-2`} value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} /></label>
                  <label className="text-xs text-zinc-400">Publication Time<input type="time" className={`${inputClass} mt-2`} value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} /></label>
                </div>
                <p className="mt-4 text-xs text-amber-300">Scheduling is a preview only. Automatic publication requires a connected server.</p>
              </div>
              <Placeholder title="Scheduled Chapters" description="Your scheduled releases and publication calendar will appear here once online publishing is available." />
            </div>
          )}

          {section === "collaborators" && (
            <div className="space-y-5">
              <div className={cardClass}>
                <h2 className="font-bold">Invite Collaborators</h2>
                <p className="mt-2 text-sm text-zinc-400">Plan a team with artists, translators and editors.</p>
                <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                  <input className={inputClass} placeholder="Collaborator email address" value={collaboratorEmail} onChange={(e) => setCollaboratorEmail(e.target.value)} />
                  <button className={buttonClass} onClick={() => setMessage("Invitations will be enabled after account registration is connected.")}>Invite</button>
                </div>
              </div>
              <Placeholder title="Your Team" description="Collaborator accounts, permissions and access to individual series will be managed here." />
            </div>
          )}

          {section === "feedback" && (
            <div className="space-y-5">
              <Placeholder title="Reader Feedback" description="Reader comments, ratings, moderation tools and feedback will appear here after the reader accounts and comment system are connected." />
              <div className={cardClass}>
                <h2 className="font-bold">Creator Announcements</h2>
                <textarea className={`${inputClass} mt-4 min-h-28`} placeholder="Write an announcement for your readers..." value={announcement} onChange={(e) => setAnnouncement(e.target.value)} />
                <button className={`${buttonClass} mt-3`} onClick={() => setMessage("Announcements will be published when the reader notification system is connected.")}>Prepare Announcement</button>
              </div>
            </div>
          )}

          {section === "analytics" && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Views" value="—" note="Waiting for reader data" />
                <StatCard label="Followers" value="—" note="Waiting for reader accounts" />
                <StatCard label="Ratings" value="—" note="Waiting for feedback system" />
                <StatCard label="Engagement" value="—" note="Waiting for analytics" />
              </div>
              <Placeholder title="Creator Analytics" description="Charts for views, followers, chapter performance and reader engagement will be connected to real platform data." />
            </div>
          )}

          {section === "history" && (
            <div className="space-y-5">
              <Placeholder title="Version History" description="Previous versions of chapters, restored pages and revision comparisons will be available once chapter data is stored online." />
              <div className={cardClass}>
                <h2 className="font-bold">Current Workspace</h2>
                <p className="mt-3 text-sm text-zinc-400">{title} · {chapter}</p>
                <p className="mt-1 text-xs text-zinc-500">{pages.length} pages currently loaded in this session.</p>
              </div>
            </div>
          )}

          {section === "settings" && (
            <div className="space-y-5">
              <div className={cardClass}>
                <h2 className="font-bold">Creator Settings</h2>
                <div className="mt-5 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div><p className="text-sm font-semibold">Creator Name</p><p className="mt-1 text-xs text-zinc-500">Your public author name</p></div>
                    <span className="text-sm text-violet-300">Ashomir</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <div><p className="text-sm font-semibold">Manga Format</p><p className="mt-1 text-xs text-zinc-500">Default artwork format</p></div>
                    <span className="text-sm text-zinc-300">Black & White</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <div><p className="text-sm font-semibold">Reading Direction</p><p className="mt-1 text-xs text-zinc-500">Default direction for this chapter</p></div>
                    <span className="text-sm text-zinc-300">{readingDirection}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={removeSavedDraft}
                  className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/20"
                >
                  Delete Saved Draft
                </button>
              </div>
              <Placeholder title="Account & Security" description="Profile management, password, account security and creator permissions will be added with the authentication system." />
            </div>
          )}

          <footer className="mt-10 border-t border-white/10 pt-5 text-xs text-zinc-600">
            MANGA HORIZON Creator Studio · Workspace preview
          </footer>
        </section>
      </div>

      {deleteConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !seriesDeleting) {
              setDeleteConfirmOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-project-title"
            className="w-full max-w-md rounded-2xl border border-red-500/20 bg-[#151518] p-6 shadow-2xl"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/10 text-xl text-red-300">!</div>
            <h2 id="delete-project-title" className="mt-4 text-xl font-black text-white">Delete this project?</h2>
            <p className="mt-3 text-sm leading-6 text-zinc-400">
              You are about to permanently delete <span className="font-bold text-white">{title}</span>,
              including its chapters, uploaded pages and cover. This action cannot be undone.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                disabled={seriesDeleting}
                className={mutedButton}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteSeries}
                disabled={seriesDeleting}
                className="rounded-xl bg-red-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {seriesDeleting ? "Deleting..." : "Yes, Delete Project"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL IMAGE PREVIEW */}
      {previewIndex !== null && pages[previewIndex] && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4"
          onClick={closePreview}
        >
          <div
            className="mb-4 flex w-full max-w-6xl items-center justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <p className="text-sm font-bold text-white">{title} — {chapter}</p>
              <p className="mt-1 text-xs text-zinc-400">Page {previewIndex + 1} of {pages.length}</p>
            </div>
            <button type="button" onClick={closePreview} className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-lg text-white hover:bg-red-500/30">✕</button>
          </div>

          <div className="flex min-h-0 w-full max-w-6xl flex-1 items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => changePreview(-1)} className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-2xl text-white hover:bg-violet-600">‹</button>
            <div className="flex h-full min-w-0 flex-1 items-center justify-center">
              <img
                src={pages[previewIndex].url}
                alt={pages[previewIndex].name}
                className="max-h-full max-w-full object-contain"
                style={{ transform: `rotate(${pages[previewIndex].rotation}deg)` }}
              />
            </div>
            <button type="button" onClick={() => changePreview(1)} className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-2xl text-white hover:bg-violet-600">›</button>
          </div>

          <div className="mt-4 text-center">
            <p className="text-xs text-zinc-400">{pages[previewIndex].name}</p>
            <p className="mt-2 text-[10px] text-zinc-600">Arrow keys to navigate · Esc to close</p>
          </div>
        </div>
      )}
    </main>
  );
}
