import { useState, useRef } from 'react';
import { Alert } from 'react-native';
import { processBatch } from '../services/garmentPipeline';

export function useBatchUpload(onClothSaved) {
  const [batchItems, setBatchItems] = useState([]); // Array<{ uri: string, step: string, result?: any }>
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [batchSummary, setBatchSummary] = useState(null);
  const cancelBatchRef = useRef(false);

  const startBatch = async (uris) => {
    if (!uris || uris.length === 0) return;
    cancelBatchRef.current = false;
    setIsBatchProcessing(true);
    setBatchSummary(null);
    setBatchItems(uris.map((uri) => ({ uri, step: 'queued' })));

    try {
      const summary = await processBatch(uris, {
        onItemStep: (index, step) => {
          setBatchItems((prev) => {
            const next = [...prev];
            if (next[index]) {
              next[index] = { ...next[index], step };
            }
            return next;
          });
        },
        onItemResult: (index, result) => {
          setBatchItems((prev) => {
            const next = [...prev];
            if (next[index]) {
              next[index] = {
                ...next[index],
                result,
                step: result.status || next[index].step,
              };
            }
            return next;
          });

          // Kaydedilen kıyafeti ANINDA gardıroba ekle
          if (result && result.status === 'saved' && result.cloth && typeof onClothSaved === 'function') {
            onClothSaved(result.cloth);
          }
        },
        shouldCancel: () => cancelBatchRef.current,
      });

      setBatchItems((prev) =>
        prev.map((item, idx) => ({
          ...item,
          result: summary.results[idx] || item.result,
          step: summary.results[idx]?.status || item.step,
        }))
      );
      setBatchSummary(summary);
    } catch (err) {
      Alert.alert('Toplu Yükleme Hatası', err.message || String(err));
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const stopBatch = () => {
    cancelBatchRef.current = true;
  };

  const clearBatch = () => {
    setBatchItems([]);
    setBatchSummary(null);
  };

  const editNeedsReview = (item, index) => {
    const res = item.result || {};
    const garmentData = {
      cleanUri: res.cleanUri || item.uri,
      originalUri: res.originalUri || item.uri,
      removed: Boolean(res.removed),
    };
    setBatchItems((prev) => prev.filter((_, i) => i !== index));
    if (batchItems.length <= 1) {
      setBatchSummary(null);
    }
    return garmentData;
  };

  const completedCount = batchItems.filter(
    (i) =>
      i.step === 'saved' ||
      i.step === 'needs_review' ||
      i.step === 'failed' ||
      i.step === 'cancelled'
  ).length;

  const batchProgressText =
    batchItems.length > 0 ? `${completedCount}/${batchItems.length}` : null;

  return {
    batchItems,
    isBatchProcessing,
    batchSummary,
    completedCount,
    batchProgressText,
    startBatch,
    stopBatch,
    clearBatch,
    editNeedsReview,
  };
}
