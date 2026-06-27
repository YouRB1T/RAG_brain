export type SearchStatusState = 'idle' | 'searching' | 'answered' | 'history' | 'error';

export type SearchStatus = {
  state: SearchStatusState;
  label: string;
};

export type ProjectActivity = {
  kind: string;
  status: string;
  label: string;
};

export type ProjectActivityCard = {
  key: 'import' | 'indexing' | 'search';
  title: string;
  status: string;
  tone: 'idle' | 'active' | 'done' | 'error';
};

export type ProjectActivityInput = {
  projectStatus?: string;
  jobs?: Record<string, number>;
  searchStatus: SearchStatus;
};

export type ProjectRowLike = {
  projectId: string;
  sourceType: string;
  sourceRef: string;
  displayName?: string | null;
  status: string;
  activity?: ProjectActivity;
};

export function buildProjectActivityCards(input: ProjectActivityInput): ProjectActivityCard[] {
  return [
    buildImportCard(input.projectStatus),
    buildIndexingCard(input.projectStatus),
    {
      key: 'search',
      title: 'Поиск',
      status: input.searchStatus.label,
      tone: searchTone(input.searchStatus.state)
    }
  ];
}

export function resolveProjectRowActivity(
  project: ProjectRowLike,
  input: {
    selectedProjectId: string;
    searchStatus: SearchStatus;
    reportPolling: boolean;
  }
): ProjectActivity {
  if (project.projectId === input.selectedProjectId) {
    if (input.searchStatus.state === 'searching') {
      return {
        kind: 'search',
        status: 'searching',
        label: 'поиск ответа'
      };
    }

    if (input.reportPolling) {
      return {
        kind: 'report',
        status: 'running',
        label: 'формируется отчет'
      };
    }
  }

  return project.activity ?? activityFromStatus(project.status);
}

export function getProjectDisplayTitle(project: ProjectRowLike): string {
  const displayName = project.displayName?.trim();
  if (displayName) {
    return displayName;
  }

  return shortSourceRef(project);
}

function buildImportCard(projectStatus: string | undefined): ProjectActivityCard {
  if (projectStatus === 'importing') {
    return {
      key: 'import',
      title: 'Импорт',
      status: 'в работе',
      tone: 'active'
    };
  }

  if (projectStatus === 'failed') {
    return {
      key: 'import',
      title: 'Импорт',
      status: 'ошибка',
      tone: 'error'
    };
  }

  if (projectStatus) {
    return {
      key: 'import',
      title: 'Импорт',
      status: 'завершен',
      tone: 'done'
    };
  }

  return {
    key: 'import',
    title: 'Импорт',
    status: 'ожидание',
    tone: 'idle'
  };
}

function buildIndexingCard(projectStatus: string | undefined): ProjectActivityCard {
  if (projectStatus === 'quick-indexing') {
    return {
      key: 'indexing',
      title: 'Индексация',
      status: 'быстрый индекс',
      tone: 'active'
    };
  }

  if (projectStatus === 'deep-indexing') {
    return {
      key: 'indexing',
      title: 'Индексация',
      status: 'глубокий индекс',
      tone: 'active'
    };
  }

  if (projectStatus === 'ready') {
    return {
      key: 'indexing',
      title: 'Индексация',
      status: 'готово',
      tone: 'done'
    };
  }

  if (projectStatus === 'partial') {
    return {
      key: 'indexing',
      title: 'Индексация',
      status: 'частично готово',
      tone: 'done'
    };
  }

  if (projectStatus === 'failed') {
    return {
      key: 'indexing',
      title: 'Индексация',
      status: 'ошибка',
      tone: 'error'
    };
  }

  return {
    key: 'indexing',
    title: 'Индексация',
    status: 'ожидание',
    tone: 'idle'
  };
}

function searchTone(state: SearchStatusState): ProjectActivityCard['tone'] {
  if (state === 'searching') {
    return 'active';
  }

  if (state === 'answered' || state === 'history') {
    return 'done';
  }

  if (state === 'error') {
    return 'error';
  }

  return 'idle';
}

function activityFromStatus(status: string): ProjectActivity {
  const labels: Record<string, ProjectActivity> = {
    importing: {
      kind: 'import',
      status: 'importing',
      label: 'импортируется'
    },
    'quick-indexing': {
      kind: 'indexing',
      status: 'quick-indexing',
      label: 'быстрый индекс'
    },
    'deep-indexing': {
      kind: 'indexing',
      status: 'deep-indexing',
      label: 'глубокий индекс'
    },
    ready: {
      kind: 'idle',
      status: 'ready',
      label: 'готово'
    },
    partial: {
      kind: 'indexing',
      status: 'partial',
      label: 'частично готово'
    },
    failed: {
      kind: 'error',
      status: 'failed',
      label: 'ошибка'
    }
  };

  return labels[status] ?? {
    kind: 'idle',
    status,
    label: status
  };
}

function shortSourceRef(project: Pick<ProjectRowLike, 'sourceType' | 'sourceRef'>): string {
  if (project.sourceType === 'zip') {
    return project.sourceRef;
  }

  try {
    const url = new URL(project.sourceRef);
    return url.pathname.replace(/^\/|\.git$/g, '') || project.sourceRef;
  } catch {
    return project.sourceRef;
  }
}
