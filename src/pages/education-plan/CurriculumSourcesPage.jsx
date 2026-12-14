import { SelectField } from '@/components/form/Field';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Card, PageHead } from '@/components/education-plan/eduUi';
import { GoalPicker } from '@/components/education-plan/GoalPicker';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { useCurriculum } from '@/hooks/education-plan/useCurriculum';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { ageRangeOptions, rangeOptionId } from '@/models/education-plan/educationPlanConstants';
import { useYearAgeGroups } from '@/hooks/education-plan/useYearAgeGroups';
import { withSelected } from '@/models/education-plan/yearAgeGroups.mjs';
import { curriculumPickTree, curriculumTree } from '@/models/education-plan/curriculum.mjs';

// Số mục tiêu của các lĩnh vực (lĩnh vực → lĩnh vực con → kết quả cần đạt → mục tiêu)
const goalCount = (domains) =>
  domains.reduce((n, d) => n + d.subs.reduce((m, s) => m + s.groups.reduce((k, g) => k + g.goals.length, 0), 0), 0);

const fmtIso = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

/**
 * Trang đối chiếu nguồn Chương trình GDMN của Bộ (BE:EDU-28). Giao diện như hộp "Lấy từ Chương trình của Bộ" (Tiền 03/11):
 * cùng danh sách (lĩnh vực con / kết quả cần đạt / mã MT), cùng bộ lọc gợi ý nội dung, chỉ xem.
 */
export default function CurriculumSourcesPage() {
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();
  // BE:EDU-98 (Tiền 29/11/2026): chỉ nhóm tuổi đã cấu hình cho năm học đang chọn
  const { yearOption } = useEducationPlan();
  const { groups: yearGroups, error: yearGroupsError } = useYearAgeGroups(yearOption?.id);
  const requestedAgeGroup = params.get('ageGroup');
  const ageOptions = ageRangeOptions(withSelected(yearGroups, requestedAgeGroup));
  const ageGroupId =
    ageOptions.find((option) => option.id === requestedAgeGroup)?.id || rangeOptionId(requestedAgeGroup, ageOptions) || ageOptions[0]?.id;
  const waitingForYearGroups = yearOption?.id != null && yearGroups == null && !yearGroupsError;
  const schoolYearId = yearGroups?.some((group) => group.id === ageGroupId) ? yearOption.id : undefined;
  const tab = params.get('tab') === 'contents' ? 'contents' : 'goals';
  const data = useCurriculum(ageGroupId, { enabled: !waitingForYearGroups, schoolYearId });
  const tree = useMemo(() => curriculumTree(data.goals), [data.goals]);
  // Mục tiêu giữ id cg-{id} để đường dẫn đối chiếu (#cg-…) từ kế hoạch vẫn cuộn đúng chỗ
  const pickTree = useMemo(() => curriculumPickTree(tree, (id) => `cg-${id}`), [tree]);
  const [domainFilter, setDomainFilter] = useState('');
  const [goalDomain, setGoalDomain] = useState('');
  const [subFilter, setSubFilter] = useState('');
  const source = data.sources[0];
  const inDomain = data.contents.filter((c) => !domainFilter || c.domainName === domainFilter);
  const subDomains = [...new Set(inDomain.map((c) => c.subDomain).filter(Boolean))];
  const suggestions = inDomain.filter((c) => !subFilter || c.subDomain === subFilter);

  useEffect(() => {
    if (!data.loading && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [data.loading, hash]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  return (
    <div className="page ga-page ga-cur-page">
      <div className="ga-sticky-head">
        <PageHead crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: 'Nguồn chương trình của Bộ' }]} title="Nguồn chương trình của Bộ" />
        <div className="card mb-16">
          <div className="filter-bar">
            <div className="field">
              <label className="field__label" htmlFor="src-age">
                Nhóm tuổi
              </label>
              <select
                id="src-age"
                className="select"
                value={ageGroupId}
                onChange={(e) => {
                  setParam('ageGroup', e.target.value);
                  setDomainFilter('');
                  setGoalDomain('');
                  setSubFilter('');
                }}
              >
                {ageOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="src-catalog">
                Danh mục
              </label>
              <SelectField id="src-catalog" value={tab} onChange={(e) => setParam('tab', e.target.value)}>
                <option value="goals">Mục tiêu ({data.goals.length})</option>
                <option value="contents">Gợi ý nội dung ({data.contents.length})</option>
              </SelectField>
            </div>
            {tab === 'goals' && pickTree.length > 0 && (
              <div className="field">
                <label className="field__label" htmlFor="src-goal-domain">
                  Lĩnh vực
                </label>
                <SelectField id="src-goal-domain" value={goalDomain} onChange={(e) => setGoalDomain(e.target.value)}>
                  <option value="">Tất cả ({goalCount(pickTree)})</option>
                  {pickTree.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name} ({goalCount([d])})
                    </option>
                  ))}
                </SelectField>
              </div>
            )}
            {tab === 'contents' && data.contents.length > 0 && (
              <>
                <div className="field">
                  <label className="field__label" htmlFor="src-domain">
                    Lĩnh vực
                  </label>
                  <select
                    id="src-domain"
                    className="select"
                    value={domainFilter}
                    title={domainFilter || 'Tất cả lĩnh vực'}
                    onChange={(e) => {
                      setDomainFilter(e.target.value);
                      setSubFilter('');
                    }}
                  >
                    <option value="">Tất cả lĩnh vực</option>
                    {[...new Set(data.contents.map((c) => c.domainName))].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                {subDomains.length > 0 && (
                  <div className="field">
                    <label className="field__label" htmlFor="src-sub">
                      Lĩnh vực con
                    </label>
                    <select
                      id="src-sub"
                      className="select"
                      value={subFilter}
                      title={subFilter || 'Tất cả'}
                      onChange={(e) => setSubFilter(e.target.value)}
                    >
                      <option value="">Tất cả</option>
                      {subDomains.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            )}
            {source && (
              <div className="filter-bar__end ga-cur-meta">
                <span className="muted text-sm ga-cur-meta__source" title={`${source.title} — ${source.issuer}`}>
                  {source.documentNo} · {fmtIso(source.issuedDate)}
                </span>
                {source.retrievedFromUrl && (
                  <a
                    className="text-sm"
                    href={source.retrievedFromUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Trang văn bản dùng để lấy dữ liệu${source.retrievedAt ? `, lấy ngày ${fmtIso(source.retrievedAt)}` : ''}`}
                  >
                    Trang nguồn
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <Card bodyClass={null}>
        <div className="card__body stack">
          {waitingForYearGroups || data.loading ? (
            <LoadingState />
          ) : data.error ? (
            <ErrorState error={data.error} onRetry={data.reload} />
          ) : tab === 'goals' ? (
            !data.goals.length ? (
              <EmptyState title="Chưa có dữ liệu của Bộ cho nhóm tuổi này" />
            ) : (
              <GoalPicker
                key={ageGroupId}
                tree={pickTree}
                readOnly
                domain={goalDomain}
                showSearch={false}
                kindLabels={{ sub: 'Lĩnh vực con', group: 'Kết quả cần đạt' }}
              />
            )
          ) : !data.contents.length ? (
            <EmptyState title="Chưa có gợi ý nội dung cho nhóm tuổi này" />
          ) : (
            <>
              <div className="ga-cur-list ga-cur-content-list">
                {!suggestions.length && (
                  <p className="muted" role="status">
                    Không có nội dung phù hợp với bộ lọc.
                  </p>
                )}
                {suggestions.map((c, i) => {
                  const head = `${c.subDomain ? `${c.subDomain} › ` : ''}${c.categoryNo ? `${c.categoryNo}. ` : ''}${c.category}`;
                  const prev = suggestions[i - 1];
                  const showHead = !prev || `${prev.subDomain}|${prev.category}` !== `${c.subDomain}|${c.category}`;
                  return (
                    <div key={c.id} id={`cc-${c.id}`} className="ga-cur-suggestion">
                      {showHead && <div className="ga-cur-sub__name">{head}</div>}
                      <div className="ga-cur-row">
                        <span className="ga-cur-row__text">
                          {c.label && <span className="muted">{c.label}: </span>}
                          {c.text}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
