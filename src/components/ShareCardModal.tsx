import { useEffect, useRef, useState } from 'react';
import { X, Download, Copy, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { renderShareCardToCanvas, type ShareCardData } from '../utils/share-card';
import { backdrop, bottomSheet, springTransition } from '../utils/animations';
import { haptic } from '../utils/haptics';

interface ShareCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ShareCardData | null;
}

export function ShareCardModal({ isOpen, onClose, data }: ShareCardModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !data || !canvasRef.current) return;
    renderShareCardToCanvas(canvasRef.current, data);
    setCopied(false);
  }, [isOpen, data]);

  const handleDownload = () => {
    if (!canvasRef.current || !data) return;
    haptic.success();
    const link = document.createElement('a');
    const slug = data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'gridify';
    link.download = `gridify-${slug}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const handleCopy = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvasRef.current?.toBlob(resolve, 'image/png')
      );
      if (!blob || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        handleDownload();
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      haptic.success();
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      handleDownload();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && data && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <motion.div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            variants={backdrop}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={onClose}
          />
          <motion.div
            className="relative w-full sm:max-w-xl sm:rounded-2xl rounded-t-2xl bg-surface-card border border-border p-5 sm:p-6 shadow-2xl"
            variants={bottomSheet}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={springTransition}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-text-primary font-display">Share Progress Card</h3>
                <p className="text-xs text-text-muted">Export a high-resolution PNG of your streak and grid</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-1.5 text-text-muted hover:text-text-primary hover:bg-surface-elevated transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-border bg-[#090a0c]">
              <canvas
                ref={canvasRef}
                className="w-full h-auto block"
                aria-label={`Progress card preview for ${data.title}`}
              />
            </div>

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated px-4 py-3 text-sm font-medium text-text-primary hover:bg-surface-hover transition-colors"
              >
                {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Copied PNG' : 'Copy Image'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-dark transition-colors shadow-emerald-glow"
              >
                <Download className="h-4 w-4" />
                <span>Download PNG</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
