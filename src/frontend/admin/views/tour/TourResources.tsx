import { useState, type FormEvent } from 'react';
import { AdminTable, DeleteDialog, Dialog, ListState, money, Notice } from '../../components/AdminUI';
import { errorMessage } from '../../services/useAdminResource';
import imagesApi from '../../../services/tour-image.service';
import itinerariesApi from '../../../services/itinerary.service';
import pricesApi from '../../../services/price-option.service';
import type { Tour } from '../../../types/tour.types';
import type { TourImage } from '../../../types/tour-image.types';
import type { Itinerary } from '../../../types/itinerary.types';
import type { PriceOption } from '../../../types/price-option.types';

type Editor = { kind: 'image'; image?: TourImage } | { kind: 'day'; day?: Itinerary } | { kind: 'price'; price?: PriceOption };
const editorNames = { image: 'ảnh', day: 'ngày hành trình', price: 'tùy chọn giá' };

export default function TourResources({ tour, tab }: { tour: Tour; tab: number }) {
  const [images, setImages] = useState(tour.images || []);
  const [days, setDays] = useState(tour.itineraries || []);
  const [prices, setPrices] = useState(tour.price_options || []);
  const [editor, setEditor] = useState<Editor>();
  const [deleting, setDeleting] = useState<{ name: string; remove: () => Promise<void> }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ kind: Editor['kind']; text: string }>();
  const tour_id = tour.tour_id;

  function open(next: Editor) {
    setError('');
    setEditor(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) || '').trim();
    setBusy(true);
    setError('');
    try {
      if (editor.kind === 'image') {
        const fields = { tour_id, image_url: text('image_url'), alt_text: text('alt_text'), caption: text('caption'), display_order: Number(form.get('display_order')) };
        const saved = editor.image ? await imagesApi.updateTourImage(editor.image.image_id, fields) : await imagesApi.createTourImage(fields);
        setImages((current) => [...current.filter((item) => item.image_id !== saved.image_id), saved]);
      } else if (editor.kind === 'day') {
        const fields = { tour_id, day_number: Number(form.get('day_number')), title: text('title'), description: text('description') };
        if (!fields.title || !fields.description) { setError('Vui lòng nhập tiêu đề và mô tả ngày.'); return; }
        const previous = editor.day;
        if (previous) {
          await itinerariesApi.updateItinerary(previous.itinerary_id, fields);
          setDays((current) => current.map((item) => item.itinerary_id === previous.itinerary_id ? { ...previous, ...fields } : item));
        } else {
          const saved = await itinerariesApi.createItinerary(fields);
          setDays((current) => [...current, saved]);
        }
      } else {
        const fields = { tour_id, option_name: text('option_name'), price: Number(form.get('price')) };
        if (!fields.option_name) { setError('Vui lòng nhập tên tùy chọn giá.'); return; }
        const previous = editor.price;
        if (previous) {
          await pricesApi.updatePriceOption(previous.price_option_id, fields);
          setPrices((current) => current.map((item) => item.price_option_id === previous.price_option_id ? { ...previous, ...fields } : item));
        } else {
          const saved = await pricesApi.createPriceOption(fields);
          setPrices((current) => [...current, saved]);
        }
      }
      setNotice({ kind: editor.kind, text: `Đã lưu ${editorNames[editor.kind]}.` });
      setEditor(undefined);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Không lưu được thay đổi.'));
    } finally {
      setBusy(false);
    }
  }

  function rowActions(edit: Editor, name: string, remove: () => Promise<void>) {
    return <div className="admin-row-actions">
      <button className="admin-button" type="button" onClick={() => open(edit)}>Sửa</button>
      <button className="admin-button admin-button-danger" type="button" onClick={() => setDeleting({ name, remove: async () => {
        await remove();
        setNotice({ kind: edit.kind, text: `Đã xóa ${editorNames[edit.kind]}.` });
      } })}>Xóa</button>
    </div>;
  }

  const kind = (['image', 'day', 'price'] as const)[tab - 1];
  if (!kind) return null;

  const isEdit = editor && (editor.kind === 'image' ? editor.image : editor.kind === 'day' ? editor.day : editor.price);
  return <>
    <header className="admin-panel-title">
      <h2>{kind === 'image' ? 'Thư viện ảnh' : kind === 'day' ? 'Lịch trình theo ngày' : 'Tùy chọn giá'}</h2>
      <button type="button" className="admin-button admin-button-primary" onClick={() => open({ kind })}>+ Thêm {editorNames[kind]}</button>
    </header>
    {notice?.kind === kind && <div className="px-3"><Notice>{notice.text}</Notice></div>}
    {kind === 'image' && (images.length ? <div className="admin-tour-gallery">
      {[...images].sort((a, b) => a.display_order - b.display_order).map((image) => <figure key={image.image_id}>
        <img src={image.image_url} alt={image.alt_text || ''} loading="lazy" />
        <figcaption>{image.caption || image.alt_text || `Ảnh #${image.image_id}`}</figcaption>
        {rowActions({ kind: 'image', image }, image.caption || image.alt_text || `Ảnh #${image.image_id}`, async () => {
          await imagesApi.deleteTourImage(image.image_id);
          setImages((current) => current.filter((item) => item.image_id !== image.image_id));
        })}
      </figure>)}
    </div> : <ListState empty="Chưa có ảnh trong thư viện." />)}
    {kind === 'day' && (days.length ? <AdminTable label="Lịch trình theo ngày" headings={['Ngày', 'Nội dung', 'Thao tác']}>
      {[...days].sort((a, b) => a.day_number - b.day_number).map((day) => <tr key={day.itinerary_id}>
        <td className="admin-nowrap">Ngày {day.day_number}</td><td><details><summary>{day.title}</summary><p className="admin-itinerary-description">{day.description}</p></details></td>
        <td>{rowActions({ kind: 'day', day }, day.title, async () => {
          await itinerariesApi.deleteItinerary(day.itinerary_id);
          setDays((current) => current.filter((item) => item.itinerary_id !== day.itinerary_id));
        })}</td>
      </tr>)}
    </AdminTable> : <ListState empty="Chưa có ngày nào trong lịch trình." />)}
    {kind === 'price' && (prices.length ? <AdminTable label="Tùy chọn giá" headings={['Hạng giá', { label: 'Giá gốc', numeric: true }, 'Thao tác']}>
      {prices.map((price) => <tr key={price.price_option_id}>
        <td>{price.option_name}</td><td className="admin-number">{money(price.price)}</td>
        <td>{rowActions({ kind: 'price', price }, price.option_name, async () => {
          await pricesApi.deletePriceOption(price.price_option_id);
          setPrices((current) => current.filter((item) => item.price_option_id !== price.price_option_id));
        })}</td>
      </tr>)}
    </AdminTable> : <ListState empty="Chưa có tùy chọn giá." />)}
    {deleting && <DeleteDialog name={deleting.name} onDelete={deleting.remove} onClose={() => setDeleting(undefined)} />}
    {editor && <Dialog title={`${isEdit ? 'Chỉnh sửa' : 'Thêm'} ${editorNames[editor.kind]}`} onClose={() => { if (!busy) setEditor(undefined); }}>
      <form className="admin-form-fields p-0" onSubmit={save}>
        {error && <Notice error>{error}</Notice>}
        {editor.kind === 'image' && <>
          <label>URL ảnh<input className="admin-field" name="image_url" type="url" required defaultValue={editor.image?.image_url} disabled={busy} /></label>
          <label>Văn bản thay thế<input className="admin-field" name="alt_text" defaultValue={editor.image?.alt_text || ''} disabled={busy} /></label>
          <label>Chú thích<input className="admin-field" name="caption" defaultValue={editor.image?.caption || ''} disabled={busy} /></label>
          <label>Thứ tự hiển thị<input className="admin-field" name="display_order" type="number" min={0} required defaultValue={editor.image?.display_order ?? images.length} disabled={busy} /></label>
        </>}
        {editor.kind === 'day' && <>
          <label>Ngày thứ<input className="admin-field" name="day_number" type="number" min={1} required defaultValue={editor.day?.day_number ?? Math.max(0, ...days.map((day) => day.day_number)) + 1} disabled={busy} /></label>
          <label>Tiêu đề ngày<input className="admin-field" name="title" required defaultValue={editor.day?.title} disabled={busy} /></label>
          <label>Mô tả<textarea className="admin-field" name="description" rows={5} required defaultValue={editor.day?.description} disabled={busy} /></label>
        </>}
        {editor.kind === 'price' && <>
          <label>Tên tùy chọn<input className="admin-field" name="option_name" required defaultValue={editor.price?.option_name} disabled={busy} /></label>
          <label>Giá gốc (VND)<input className="admin-field" name="price" type="number" min={0} step={1} required defaultValue={editor.price?.price} disabled={busy} /></label>
        </>}
        <div className="admin-form-actions">
          <button className="admin-button" type="button" onClick={() => setEditor(undefined)} disabled={busy}>Hủy</button>
          <button className="admin-button admin-button-primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Dialog>}
  </>;
}
