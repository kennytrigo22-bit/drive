export function MediaViewer({ url, kind }: { url: string; kind: "video" | "audio" }) {
  return (
    <div className="flex-1 flex items-center justify-center bg-surface dark:bg-surface-dark p-10">
      {kind === "video" ? (
        <video src={url} controls className="max-w-full max-h-full rounded-lg shadow-lg" />
      ) : (
        <audio src={url} controls className="w-full max-w-md" />
      )}
    </div>
  );
}
