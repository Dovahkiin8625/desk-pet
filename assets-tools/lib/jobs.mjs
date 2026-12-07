// 任务队列：出图出片是慢活，一次只跑一个，界面上看得见状态、能取消。
import { randomUUID } from 'node:crypto';

export const JOB_QUEUED = 'queued';
export const JOB_RUNNING = 'running';
export const JOB_PROGRESS = 'progress';
export const JOB_DONE = 'done';
export const JOB_FAILED = 'failed';
export const JOB_CANCELLED = 'cancelled';

/** 进度最快多久往外发一次。 */
const PROGRESS_INTERVAL = 400;

/**
 * 建一个串行队列。
 *
 * emit(event) 收到两类信息：
 *   kind：这次变更是哪一种（queued / running / progress / done / failed / cancelled）
 *   jobs：全部任务的快照，界面上照着它画列表
 *
 * options.cancelPrompt(promptId)：远端还在跑的那个活也要停掉时调它。
 * options.persist(jobs)：任务历史落盘，下次开还在。
 */
export function createJobs(emit, options = {}) {
  const cancelPrompt = options.cancelPrompt || (() => {});
  const persist = options.persist || (() => {});
  const jobs = new Map();
  const queue = [];
  let running = false;

  /**
   * 任务给界面看的字段。
   *
   * 只能是纯数据：这份东西要过 IPC 发到渲染层，
   * 混进函数或者 AbortController 之类就发不过去了。
   */
  function view(job) {
    return {
      id: job.id,
      label: job.label,
      kind: job.kind || '',
      target: job.target || null,
      status: job.status,
      index: job.index,
      total: job.total,
      error: job.error || '',
      elapsed: job.elapsed || 0,
      startedAt: job.startedAt || 0,
      progress: job.progress || null,
      result: job.result || null,
    };
  }

  function snapshot() {
    return [...jobs.values()].map(view);
  }

  function publish(kind, job) {
    const list = snapshot();
    emit({ kind, job: job ? view(job) : null, jobs: list });
    // 进度那类太密，不落盘；状态变了才记。
    if (kind !== JOB_PROGRESS) persist(list);
  }

  function cancelJob(id) {
    const job = jobs.get(id);
    if (!job) return false;
    if (job.status !== JOB_QUEUED && job.status !== JOB_RUNNING) return false;
    job.status = JOB_CANCELLED;
    if (job.startedAt) job.elapsed = Date.now() - job.startedAt;
    if (job.promptId) cancelPrompt(job.promptId);
    job.controller?.abort();
    publish(JOB_CANCELLED, job);
    return true;
  }

  async function drain() {
    if (running) return;
    running = true;
    while (queue.length) {
      const job = queue.shift();
      if (job.status === JOB_CANCELLED) continue;
      job.status = JOB_RUNNING;
      job.startedAt = Date.now();
      publish(JOB_RUNNING, job);
      const controller = new AbortController();
      job.controller = controller;
      try {
        job.result = await job.fn({
          signal: controller.signal,
          onPromptId: (id) => {
            job.promptId = id;
            if (job.status === JOB_CANCELLED) cancelPrompt(id);
          },
          onProgress: (info) => {
            const changed = info?.label !== job.progress?.label;
            job.progress = info;
            const now = Date.now();
            const finished = info?.total > 0 && info.completed >= info.total;
            if (changed || finished || now - (job.progressAt || 0) >= PROGRESS_INTERVAL) {
              job.progressAt = now;
              publish(JOB_PROGRESS, job);
            }
          },
        });
        job.status = JOB_DONE;
      } catch (err) {
        if (job.status !== JOB_CANCELLED) {
          job.status = JOB_FAILED;
          job.error = String(err?.message || err);
        }
      }
      job.elapsed = Date.now() - job.startedAt;
      // 取消时已经报过一遍了，别再报第二次。
      if (job.status !== JOB_CANCELLED) publish(job.status, job);
    }
    running = false;
  }

  return {
    /** 加一批任务（每项一个 label 与一个函数）。 */
    add(items) {
      const added = items.map((item, i) => ({
        id: randomUUID(),
        label: item.label,
        kind: item.kind || '',
        target: item.target || null,
        status: JOB_QUEUED,
        index: i + 1,
        total: items.length,
        error: '',
        elapsed: 0,
        fn: item.fn,
      }));
      queue.push(...added);
      for (const job of added) jobs.set(job.id, job);
      const list = snapshot();
      emit({ kind: JOB_QUEUED, job: null, jobs: list, count: added.length });
      persist(list);
      drain();
      return added.map((j) => j.id);
    },
    /** 全部任务的快照。 */
    list() {
      return snapshot();
    },
    /** 取消一个任务：排队的直接撤，跑着的打断。 */
    cancel(id) {
      return cancelJob(id);
    },
    /** 取消所有还在排队或跑着的。 */
    cancelAll() {
      let n = 0;
      for (const id of [...jobs.keys()]) {
        if (cancelJob(id)) n += 1;
      }
      return n;
    },
    /** 清掉已经完事的那几条：跑着的与排队的留着。 */
    clear() {
      for (const [id, job] of jobs) {
        if (job.status === JOB_DONE || job.status === JOB_FAILED || job.status === JOB_CANCELLED) {
          jobs.delete(id);
        }
      }
      publish('cleared', null);
    },
    /**
     * 恢复上次的历史。
     *
     * 上次没跑完的活恢复不了：它们算作已取消。
     */
    restore(rows) {
      for (const row of rows || []) {
        if (!row?.id || !row.label) continue;
        const done = row.status === JOB_DONE || row.status === JOB_FAILED;
        jobs.set(row.id, {
          id: row.id,
          label: row.label,
          kind: row.kind || '',
          target: row.target || null,
          status: done ? row.status : JOB_CANCELLED,
          index: row.index || 1,
          total: row.total || 1,
          error: row.error || '',
          elapsed: row.elapsed || 0,
          startedAt: row.startedAt || 0,
          progress: null,
          result: row.result || null,
        });
      }
    },
  };
}
