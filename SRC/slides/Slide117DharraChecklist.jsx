import React from 'react';
import SessionInfoLine from '../components/SessionInfoLine';
import DharraChecklistScreen from '../components/DharraChecklistScreen';
import { findTransactionModuleItem } from '../data/transactionModuleConfig';

/** VFP DO FORM dharrachk — Dharra checklist */
export default function Slide117DharraChecklist({ apiBase, formData, userName, onPrev }) {
  const meta = findTransactionModuleItem('dharra-list');

  return (
    <div className="slide voucher-entry-hub voucher-entry-hub--purchase">
      <div className="voucher-entry-hub__shell">
        <header className="voucher-entry-hub__head">
          <h2 className="voucher-entry-hub__title">{meta?.title || 'Dharra Checklist'}</h2>
          <SessionInfoLine formData={formData} userName={userName} helpReportId="dharra-list" />
        </header>
        <div className="voucher-entry-hub__body">
          <section className="voucher-entry-hub__primary">
            <DharraChecklistScreen apiBase={apiBase} formData={formData} userName={userName} onBack={onPrev} />
          </section>
        </div>
      </div>
    </div>
  );
}
