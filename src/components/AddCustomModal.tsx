import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Clapperboard,
  Film,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { Modal } from './Modal';
import { Cover } from './Cover';
import { Segmented } from './Segmented';
import { useLibrary } from '../context/LibraryContext';
import { doneButtonLabel } from '../lib/format';
import type { ItemStatus, MediaType } from '../types';

type AddStatus = 'done' | 'in_progress' | 'want';

const GENRES: Record<MediaType, string[]> = {
  book: ['رواية', 'أدب عربي', 'خيال علمي', 'فانتازيا', 'كلاسيكيات', 'تنمية ذاتية', 'فلسفة', 'تاريخ', 'بوليسية', 'رومانسية', 'قصص قصيرة'],
  movie: ['دراما', 'أكشن', 'خيال علمي', 'جريمة', 'أنيميشن', 'كوميديا', 'رعب', 'رومانسية', 'تاريخي', 'مغامرة', 'وثائقي'],
  series: ['دراما', 'جريمة', 'خيال علمي', 'فانتازيا', 'كوميديا', 'أنيميشن', 'غموض', 'أكشن', 'تاريخي', 'رعب'],
};

const STATUS_LABELS: Record<AddStatus, Record<'book' | 'screen', string>> = {
  done: { book: 'قرأته ✓', screen: 'شاهدته ✓' },
  in_progress: { book: 'أقرأه حاليًا', screen: 'بشاهده حاليًا' },
  want: { book: 'قائمة القراءة', screen: 'قائمة المشاهدة' },
};

interface FormErrors {
  title?: string;
  cover?: string;
  year?: string;
  pages?: string;
  minutes?: string;
}

export function AddCustomModal() {
  const { customOpen, closeCustomAdd, addManual, findInLibrary, openDetail, pushToast } = useLibrary();

  const [mediaType, setMediaType] = useState<MediaType>('book');
  const [title, setTitle] = useState('');
  const [creator, setCreator] = useState('');
  const [year, setYear] = useState('');
  const [genre, setGenre] = useState('');
  const [pages, setPages] = useState('');
  const [minutes, setMinutes] = useState('');
  const [cover, setCover] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<AddStatus>('done');
  const [errors, setErrors] = useState<FormErrors>({});
  const [coverPreviewBroken, setCoverPreviewBroken] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (customOpen && !wasOpen.current) {
      setMediaType(customOpen);
      setTitle('');
      setCreator('');
      setYear('');
      setGenre('');
      setPages('');
      setMinutes('');
      setCover('');
      setDescription('');
      setStatus('done');
      setErrors({});
    }
    wasOpen.current = customOpen !== null;
  }, [customOpen]);

  useEffect(() => {
    setCoverPreviewBroken(false);
  }, [cover]);

  const isBook = mediaType === 'book';
  const open = customOpen !== null;

  const changeType = (t: MediaType) => {
    setMediaType(t);
    setGenre('');
    setErrors({});
  };

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!title.trim()) next.title = 'اكتب اسم العمل الأول — ده أهم حاجة.';
    const c = cover.trim();
    if (c && !/^https?:\/\/.+/i.test(c) && !c.startsWith('/')) {
      next.cover = 'رابط الغلاف لازم يبدأ بـ http:// أو https:// (أو سيبه فاضي).';
    }
    if (year.trim()) {
      const y = Number(year);
      if (!Number.isFinite(y) || y < 1000 || y > 2100) next.year = 'سنة صحيحة بين 1000 و2100.';
    }
    if (isBook && pages.trim()) {
      const p = Number(pages);
      if (!Number.isFinite(p) || p <= 0) next.pages = 'عدد صفحات صحيح أكبر من صفر.';
    }
    if (!isBook && minutes.trim()) {
      const m = Number(minutes);
      if (!Number.isFinite(m) || m <= 0) next.minutes = 'مدة صحيحة بالدقايق أكبر من صفر.';
    }
    return next;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.title) titleRef.current?.focus();
      return;
    }
    const cleanTitle = title.trim();
    const cleanCreator = creator.trim();
    const existing = findInLibrary({ mediaType, title: cleanTitle, creator: cleanCreator || undefined });
    if (existing) {
      closeCustomAdd();
      pushToast(`«${existing.title}» موجود بالفعل في مكتبتك — فتحناه لك`, { tone: 'info' });
      openDetail(existing.id);
      return;
    }
    const created = addManual(
      {
        mediaType,
        title: cleanTitle,
        creator: cleanCreator,
        year: year.trim() ? Number(year) : undefined,
        cover: cover.trim() || undefined,
        genre: genre.trim() || undefined,
        description: description.trim() || undefined,
        pages: isBook && pages.trim() ? Number(pages) : undefined,
        totalMinutes: !isBook && minutes.trim() ? Number(minutes) : undefined,
      },
      status as ItemStatus,
    );
    if (status === 'done') closeCustomAdd();
    else {
      closeCustomAdd();
      openDetail(created.id);
    }
  };

  const creatorLabel = isBook ? 'المؤلف' : mediaType === 'movie' ? 'المخرج' : 'المخرج / صاحب الفكرة';
  const creatorPlaceholder = isBook ? 'مثلاً: نجيب محفوظ' : mediaType === 'movie' ? 'مثلاً: Christopher Nolan' : 'مثلاً: Vince Gilligan';
  const titlePlaceholder = isBook ? 'مثلاً: الحرافيش' : mediaType === 'movie' ? 'مثلاً: Inception' : 'مثلاً: Chernobyl';
  const coverUrl = cover.trim();
  const previewTitle = title.trim() || 'اسم العمل هيظهر هنا';
  const previewCreator = creator.trim() || (isBook ? 'اسم المؤلف' : 'اسم المخرج');
  const previewGenre = genre.trim() || (isBook ? 'كتاب' : mediaType === 'movie' ? 'فيلم' : 'مسلسل');

  return (
    <Modal
      open={open}
      onClose={closeCustomAdd}
      size="lg"
      ariaLabel="إضافة حكاية يدويًا"
      layer={212}
      initialFocusRef={titleRef}
      className="add-panel"
    >
      <form className="add" onSubmit={handleSubmit} noValidate>
        <header className="add-head">
          <span className="icon-badge gold">
            <Plus size={22} />
          </span>
          <div>
            <h2>أضف حكاية يدويًا</h2>
            <p>مش لاقيها في البحث؟ اكتب تفاصيلها واختار غلافها (أو سيبنا نعملها غلاف فني باسمها).</p>
          </div>
        </header>

        <div className="add-type-row">
          <div className="add-type" role="radiogroup" aria-label="نوع العمل">
            {(
              [
                { value: 'book', label: 'كتاب / رواية', icon: BookOpen },
                { value: 'movie', label: 'فيلم', icon: Film },
                { value: 'series', label: 'مسلسل', icon: Tv },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = mediaType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`add-type-btn ${active ? 'active' : ''}`}
                  onClick={() => changeType(opt.value)}
                >
                  <Icon size={18} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          <span className="add-type-hint">
            <Clapperboard size={14} /> هيتضاف لقسم {isBook ? 'الكتب والروايات' : 'الأفلام والمسلسلات'}
          </span>
        </div>

        <div className="add-body">
          <div className="add-preview-col">
            <div className="add-preview">
              <div className="add-preview-cover">
                <Cover src={coverUrl && !coverPreviewBroken ? coverUrl : undefined} title={previewTitle} creator={previewCreator} priority />
                {coverUrl && coverPreviewBroken ? (
                  <span className="add-preview-warn">
                    <X size={12} /> الرابط مش راضي يفتح — استخدمنا الغلاف الفني
                  </span>
                ) : null}
                {coverUrl && !coverPreviewBroken ? (
                  <img
                    src={coverUrl}
                    alt=""
                    className="sr-only"
                    onError={() => setCoverPreviewBroken(true)}
                    referrerPolicy="no-referrer"
                  />
                ) : null}
              </div>
              <div className="add-preview-meta">
                <span className={`pill ${isBook ? 'gold' : mediaType === 'movie' ? 'rose' : 'teal'}`}>{previewGenre}</span>
                <strong className="clamp-2">{previewTitle}</strong>
                <span className="clamp-1">{previewCreator}</span>
              </div>
            </div>
            <p className="add-preview-note">
              <Sparkles size={13} /> دي معاينة مباشرة — كل ما تكتب، الغلاف والاسم بيتحدثوا.
            </p>
          </div>

          <div className="add-fields">
            <div className="field add-span-2">
              <label className="field-label" htmlFor="add-title">
                اسم العمل <em>*</em>
              </label>
              <input
                ref={titleRef}
                id="add-title"
                className={`input ${errors.title ? 'input-error' : ''}`}
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
                }}
                placeholder={titlePlaceholder}
                maxLength={140}
                aria-invalid={Boolean(errors.title)}
                autoComplete="off"
              />
              {errors.title ? <span className="field-error">{errors.title}</span> : null}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="add-creator">
                {creatorLabel}
              </label>
              <input
                id="add-creator"
                className="input"
                type="text"
                value={creator}
                onChange={(e) => setCreator(e.target.value)}
                placeholder={creatorPlaceholder}
                maxLength={90}
                autoComplete="off"
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="add-year">
                سنة الإصدار
              </label>
              <input
                id="add-year"
                className={`input num ${errors.year ? 'input-error' : ''}`}
                type="number"
                inputMode="numeric"
                value={year}
                onChange={(e) => {
                  setYear(e.target.value);
                  if (errors.year) setErrors((p) => ({ ...p, year: undefined }));
                }}
                placeholder={isBook ? '1985' : '2014'}
                min={1000}
                max={2100}
              />
              {errors.year ? <span className="field-error">{errors.year}</span> : null}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="add-genre">
                التصنيف
              </label>
              <input
                id="add-genre"
                className="input"
                type="text"
                list="add-genre-list"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                placeholder={isBook ? 'رواية، خيال علمي…' : 'دراما، أكشن…'}
                maxLength={40}
                autoComplete="off"
              />
              <datalist id="add-genre-list">
                {GENRES[mediaType].map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>

            {isBook ? (
              <div className="field">
                <label className="field-label" htmlFor="add-pages">
                  عدد الصفحات
                </label>
                <input
                  id="add-pages"
                  className={`input num ${errors.pages ? 'input-error' : ''}`}
                  type="number"
                  inputMode="numeric"
                  value={pages}
                  onChange={(e) => {
                    setPages(e.target.value);
                    if (errors.pages) setErrors((p) => ({ ...p, pages: undefined }));
                  }}
                  placeholder="320"
                  min={1}
                />
                {errors.pages ? <span className="field-error">{errors.pages}</span> : null}
              </div>
            ) : (
              <div className="field">
                <label className="field-label" htmlFor="add-minutes">
                  المدة بالدقايق {mediaType === 'series' ? '(إجمالي الحلقات)' : ''}
                </label>
                <input
                  id="add-minutes"
                  className={`input num ${errors.minutes ? 'input-error' : ''}`}
                  type="number"
                  inputMode="numeric"
                  value={minutes}
                  onChange={(e) => {
                    setMinutes(e.target.value);
                    if (errors.minutes) setErrors((p) => ({ ...p, minutes: undefined }));
                  }}
                  placeholder={mediaType === 'movie' ? '148' : '480'}
                  min={1}
                />
                {errors.minutes ? <span className="field-error">{errors.minutes}</span> : null}
              </div>
            )}

            <div className="field add-span-2">
              <label className="field-label" htmlFor="add-cover">
                <ImageIcon size={14} /> رابط صورة الغلاف <em className="optional">(اختياري)</em>
              </label>
              <input
                id="add-cover"
                className={`input ltr ${errors.cover ? 'input-error' : ''}`}
                type="url"
                value={cover}
                onChange={(e) => {
                  setCover(e.target.value);
                  if (errors.cover) setErrors((p) => ({ ...p, cover: undefined }));
                }}
                placeholder="https://example.com/cover.jpg"
                autoComplete="off"
                spellCheck={false}
              />
              {errors.cover ? (
                <span className="field-error">{errors.cover}</span>
              ) : (
                <span className="field-hint">انسخ رابط الصورة من أي موقع. لو سيبتها فاضية، هنصمّم غلاف فني أنيق باسم العمل.</span>
              )}
            </div>

            <div className="field add-span-2">
              <label className="field-label" htmlFor="add-desc">
                نبذة قصيرة <em className="optional">(اختياري)</em>
              </label>
              <textarea
                id="add-desc"
                className="input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="عن إيه العمل؟ أو ليه عايز تقراه/تشاهده؟"
                rows={2}
                maxLength={420}
              />
            </div>

            <div className="field add-span-2">
              <span className="field-label">هتضيفه بإيه حالة؟</span>
              <Segmented<AddStatus>
                layoutId="add-status"
                calm
                small
                ariaLabel="حالة العمل عند الإضافة"
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'done', label: STATUS_LABELS.done[isBook ? 'book' : 'screen'] },
                  { value: 'in_progress', label: STATUS_LABELS.in_progress[isBook ? 'book' : 'screen'] },
                  { value: 'want', label: STATUS_LABELS.want[isBook ? 'book' : 'screen'] },
                ]}
              />
            </div>
          </div>
        </div>

        <footer className="add-foot">
          <span className="add-foot-note">
            {status === 'done'
              ? `هنعلّمها «${doneButtonLabel(mediaType)}» ونحتفل معاك 🎉`
              : `هنضيفها لمكتبتك كـ«${STATUS_LABELS[status][isBook ? 'book' : 'screen']}»`}
          </span>
          <div className="add-foot-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={closeCustomAdd}>
              إلغاء
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={16} /> أضف للمكتبة
            </button>
          </div>
        </footer>
      </form>
    </Modal>
  );
}
