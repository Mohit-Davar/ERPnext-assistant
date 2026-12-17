import applyWorkflow from '@/modules/crud/tools/apply-workflow.ts';
import bulkCreate from '@/modules/crud/tools/bulk-create.ts';
import bulkUpdate from '@/modules/crud/tools/bulk-update.ts';
import callMethod from '@/modules/crud/tools/call-method.ts';
import cancelDoc from '@/modules/crud/tools/cancel-doc.ts';
import countDocs from '@/modules/crud/tools/count-docs.ts';
import createDoc from '@/modules/crud/tools/create-doc.ts';
import deleteDoc from '@/modules/crud/tools/delete-doc.ts';
import getDocHistory from '@/modules/crud/tools/get-doc-history.ts';
import getDoc from '@/modules/crud/tools/get-doc.ts';
import getSeries from '@/modules/crud/tools/get-series.ts';
import setSeriesCounter from '@/modules/crud/tools/set-series-counter.ts';
import getDoctypeMeta from '@/modules/crud/tools/get-doctype-meta.ts';
import listDocs from '@/modules/crud/tools/list-docs.ts';
import renameDoc from '@/modules/crud/tools/rename-doc.ts';
import runReport from '@/modules/crud/tools/run-report.ts';
import searchLink from '@/modules/crud/tools/search-link.ts';
import submitDoc from '@/modules/crud/tools/submit-doc.ts';
import updateDoc from '@/modules/crud/tools/update-doc.ts';
import type { Module } from '@/server/module.ts';

export const crudModule: Module = {
  name: 'crud',
  enabled: (config) => Boolean(config.erpUrl),
  instructions: `Never invent doctype or field names: call erp_get_doctype_meta first; resolve fuzzy names with erp_search_link. Every write (create/update/delete/submit/cancel/rename/bulk/workflow/call) returns a preview plan, not a change.`,
  groups: {
    read: [
      'erp_get_doctype_meta',
      'erp_list_docs',
      'erp_get_doc',
      'erp_count_docs',
      'erp_search_link',
      'erp_run_report',
      'erp_get_doc_history',
      'erp_get_series',
    ],
    write: [
      'erp_create_doc',
      'erp_update_doc',
      'erp_delete_doc',
      'erp_submit_doc',
      'erp_cancel_doc',
      'erp_rename_doc',
      'erp_bulk_create',
      'erp_bulk_update',
      'erp_apply_workflow',
      'erp_call_method',
      'erp_set_series_counter',
    ],
  },
  tools: [
    getDoctypeMeta,
    listDocs,
    getDoc,
    countDocs,
    searchLink,
    runReport,
    getDocHistory,
    createDoc,
    updateDoc,
    deleteDoc,
    submitDoc,
    cancelDoc,
    renameDoc,
    bulkCreate,
    bulkUpdate,
    applyWorkflow,
    callMethod,
    getSeries,
    setSeriesCounter,
  ],
};
