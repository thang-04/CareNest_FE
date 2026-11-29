import { useAsync } from '@/hooks/useAsync';
import { getGoalSource, listGoalSources } from '@/services/education-plan/educationPlanService';

const keyed = async (key, load) => {
  try {
    return { key, value: await load() };
  } catch (error) {
    error.importKey = key;
    throw error;
  }
};

export function useGoalImportSources({
  schoolYear,
  schoolYearId,
  ageGroupId,
  ageRange,
  excludeId,
  sourceId,
  actor,
  planLevel = 'TEAM',
  enabled = true,
}) {
  const active = enabled && !!(schoolYearId ?? schoolYear);
  const listKey = JSON.stringify([
    schoolYearId ?? schoolYear,
    ageGroupId,
    ageRange,
    excludeId,
    planLevel,
    actor.id,
    actor.role,
    actor.ageGroupId,
  ]);
  const list = useAsync(
    () => keyed(listKey, () => listGoalSources({ schoolYear, schoolYearId, ageGroupId, ageRange, excludeId, planLevel }, actor)),
    [listKey],
    { enabled: active },
  );
  const listError = list.error?.importKey === listKey ? list.error : null;
  const listReady = list.data?.key === listKey;
  const sources = active && listReady ? list.data.value : [];
  const selected = sources.find((item) => item.id === sourceId) || sources[0];
  const currentId = selected?.id || '';
  const sourceKey = `${listKey}:${currentId}`;
  const readSource = async () => {
    const source = await getGoalSource(currentId, actor);
    if (
      ageRange &&
      (source.ageGroupId !== selected.ageGroupId || String(source.schoolYearId) !== String(schoolYearId) || source.planLevel !== planLevel)
    ) {
      throw new Error('Kế hoạch nguồn không còn thuộc năm học và nhóm tuổi đã chọn.');
    }
    return source;
  };
  const detail = useAsync(() => keyed(sourceKey, readSource), [sourceKey], { enabled: !!currentId });
  const sourceError = detail.error?.importKey === sourceKey ? detail.error : null;
  const sourceReady = detail.data?.key === sourceKey;
  return {
    sources,
    sourceId: currentId,
    source: sourceReady ? detail.data.value : null,
    sourceKey,
    listError,
    sourceError,
    loadingList: active && (list.loading || (!listReady && !listError)),
    loadingSource: !!currentId && (detail.loading || (!sourceReady && !sourceError)),
    reloadList: list.reload,
    reloadSource: detail.reload,
    readFresh: readSource,
  };
}
