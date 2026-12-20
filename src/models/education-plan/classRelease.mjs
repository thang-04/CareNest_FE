// EDU-112. Chỉ lấy quyền và định danh từ hồ sơ đang làm. Nội dung phải thuộc cùng lần ban hành.
function requireRelease(value) {
  if (!value) throw new Error('Không tìm thấy dữ liệu của phiên bản đã ban hành. Vui lòng mở lại từ danh sách kế hoạch.');
  return value;
}

async function readRelease(root, release, fetchRelease) {
  const snapshot = await fetchRelease(release.id);
  requireRelease(String(snapshot.id) === String(release.id));
  const member = requireRelease(snapshot.members.find((m) => m.kind === root.kind && m.docKey === root.id));
  const issued = {
    id: root.id,
    kind: root.kind,
    classId: root.classId,
    yearPlanId: root.yearPlanId,
    status: 'APPROVED',
    releases: root.releases,
    releaseVersion: release.version,
    permissions: { canEdit: false, canExport: root.permissions?.canExport === true },
    approvals: member.approvals,
    printSnapshot: member.printSnapshot ?? snapshot.signatures,
    domainLabels: snapshot.domainLabels,
    releasedView: true,
    completedAt: release.releasedAt,
  };
  return { issued, members: snapshot.members };
}

function documents(snapshot, kind, live) {
  const { issued, members } = snapshot;
  return members
    .filter((m) => m.kind === kind)
    .map((m) => {
      const source = live.find((d) => d.id === m.docKey && d.yearPlanId === issued.yearPlanId && d.classId === issued.classId);
      const content = requireRelease(m.content);
      const fields =
        kind === 'theme'
          ? ['rows', 'envIn', 'envOut', 'activities', 'customTicks']
          : kind === 'week'
            ? ['aims', 'grid', 'prep', 'picks', 'unlinked', 'weekNo', 'corners', 'cards']
            : ['days', 'dayGoals', 'week'];
      return {
        ...Object.fromEntries(fields.filter((k) => k in content).map((k) => [k, content[k]])),
        id: m.docKey,
        kind,
        classId: issued.classId,
        yearPlanId: issued.yearPlanId,
        themeId:
          kind === 'theme'
            ? requireRelease(issued.themeIds.find((id) => m.docKey === `tp_${issued.classId}_${id}`))
            : (issued.themeId ?? source?.themeId),
        weekStart: m.weekStart,
        status: 'APPROVED',
        containerStatus: 'APPROVED',
        containerKey: issued.id,
        permissions: { canEdit: false, canExport: source?.permissions?.canExport === true },
        isDayAuthor: source?.isDayAuthor,
        ...(kind === 'day' ? { effectiveWeek: content.week ? 'dossier' : 'semester' } : {}),
        releasedView: true,
        domainLabels: issued.domainLabels,
        approvals: m.approvals ?? issued.approvals,
        printSnapshot: m.printSnapshot ?? issued.printSnapshot,
        completedAt: issued.completedAt,
      };
    });
}

export async function loadClassRelease(data, { kind, classId, planId, releaseId }, fetchRelease) {
  const matches = (d) => String(d.classId) === String(classId) && (!planId || String(d.yearPlanId) === String(planId));
  const day = kind === 'dossier';
  const roots = day ? data.themeDossiers : data.semesterPackages;
  const root = requireRelease(roots.find((d) => matches(d) && d.releases?.some((r) => String(r.id) === String(releaseId))));
  const selectedRelease = root.releases.find((r) => String(r.id) === String(releaseId));
  const pkg = day
    ? requireRelease(
        data.semesterPackages.find(
          (p) => matches(p) && p.yearPlanId === root.yearPlanId && p.themeIds?.map(String).includes(String(root.themeId)),
        ),
      )
    : root;
  // Cùng quy tắc putSemesterVersions của BE khi API chi tiết chưa trả semesterVersion.
  const version =
    selectedRelease.semesterVersion ??
    pkg.releases?.findLast((r) => Date.parse(r.releasedAt) <= Date.parse(selectedRelease.releasedAt))?.version ??
    1;
  const semesterRelease = day ? requireRelease(pkg.releases?.find((r) => r.version === version)) : selectedRelease;
  const semester = await readRelease(pkg, semesterRelease, fetchRelease);
  const branch = semester.members.find((m) => m.kind === 'branch');
  Object.assign(semester.issued, {
    semesterNo: pkg.semesterNo,
    themeIds: pkg.themeIds.map(String),
    branchNames: branch?.names,
    effectiveCalendar: branch?.content,
  });
  const dossier = day ? await readRelease(root, selectedRelease, fetchRelease) : null;
  if (day) dossier.issued.themeId = root.themeId;
  const dayPlans = day ? documents(dossier, 'day', data.dayPlans) : [];
  if (day) requireRelease(dayPlans.length);
  return {
    selectedRelease,
    branchPlans: [],
    semesterPackages: [semester.issued],
    themeDossiers: day ? [{ ...dossier.issued, semesterVersion: version }] : [],
    classThemePlans: documents(semester, 'theme', data.classThemePlans),
    weekPlans: documents(semester, 'week', data.weekPlans),
    dayPlans,
  };
}
