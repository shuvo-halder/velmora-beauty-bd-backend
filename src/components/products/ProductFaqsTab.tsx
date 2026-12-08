import React, { useEffect, useState } from 'react';
import { faqService } from '../../services/faq.service';
import { assignProductFaq, getProductFaqs, reorderProductFaqs, unlinkProductFaq, ProductFaqItem } from '../../services/product.service';

export interface ProductFaqsTabProps {
  productId?: string;
}

export function ProductFaqsTab({ productId }: ProductFaqsTabProps) {
  const [assigned, setAssigned] = useState<ProductFaqItem[]>([]);
  const [available, setAvailable] = useState<Array<{ id: string; question: string }>>([]);
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!productId) return;
    Promise.all([getProductFaqs(productId), faqService.getFaqs()])
      .then(([links, faqs]) => {
        setAssigned(links);
        setAvailable((Array.isArray(faqs) ? faqs : []).filter((faq: any) => faq.isActive && !faq.deletedAt));
      })
      .catch((err) => setError(err?.message || 'Could not load FAQs'));
  }, [productId]);

  const addFaq = async () => {
    if (!productId || !selectedId) return;
    setBusy(true);
    setError('');
    try {
      await assignProductFaq(productId, selectedId, assigned.length);
      setAssigned(await getProductFaqs(productId));
      setSelectedId('');
    } catch (err: any) { setError(err?.message || 'Could not assign FAQ'); }
    finally { setBusy(false); }
  };

  const removeFaq = async (faqId: string) => {
    if (!productId) return;
    setBusy(true);
    setError('');
    try {
      await unlinkProductFaq(productId, faqId);
      setAssigned(await getProductFaqs(productId));
    } catch (err: any) { setError(err?.message || 'Could not remove FAQ'); }
    finally { setBusy(false); }
  };

  const moveFaq = async (index: number, direction: -1 | 1) => {
    if (!productId) return;
    const reordered = [...assigned];
    [reordered[index], reordered[index + direction]] = [reordered[index + direction], reordered[index]];
    setBusy(true);
    setError('');
    try {
      await reorderProductFaqs(productId, reordered.map(faq => faq.id));
      setAssigned(await getProductFaqs(productId));
    } catch (err: any) { setError(err?.message || 'Could not reorder FAQs'); }
    finally { setBusy(false); }
  };

  return (
    <div className="rounded-lg border bg-card p-6 text-card-foreground shadow-sm space-y-4">
      <h3 className="text-lg font-semibold leading-none tracking-tight">Product FAQs</h3>
      {!productId ? <p className="text-sm text-muted-foreground">Save the product before assigning FAQs.</p> : <>
        <div className="flex flex-wrap gap-2">
          <select className="min-w-0 flex-1 rounded border px-3 py-2 text-sm" value={selectedId} onChange={event => setSelectedId(event.target.value)} aria-label="Select FAQ">
            <option value="">Select a FAQ</option>
            {available.filter(faq => !assigned.some(link => link.id === faq.id)).map(faq => <option key={faq.id} value={faq.id}>{faq.question}</option>)}
          </select>
          <button type="button" className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={!selectedId || busy} onClick={addFaq}>Add FAQ</button>
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {assigned.length === 0 && <p className="text-sm text-muted-foreground">No FAQs assigned.</p>}
        <ul className="space-y-2">
          {assigned.map((faq, index) => <li key={faq.id} className="flex flex-wrap items-center gap-2 rounded border p-3 text-sm">
            <span className="min-w-0 flex-1">{faq.question}</span>
            <button type="button" disabled={busy || index === 0} onClick={() => moveFaq(index, -1)} aria-label={`Move ${faq.question} up`}>↑</button>
            <button type="button" disabled={busy || index === assigned.length - 1} onClick={() => moveFaq(index, 1)} aria-label={`Move ${faq.question} down`}>↓</button>
            <button type="button" disabled={busy} className="text-red-600" onClick={() => removeFaq(faq.id)}>Remove</button>
          </li>)}
        </ul>
      </>}
    </div>
  );
}

export default ProductFaqsTab;
