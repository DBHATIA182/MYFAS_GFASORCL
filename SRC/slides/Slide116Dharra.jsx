import React from 'react';
import SessionInfoLine from '../components/SessionInfoLine';
import DharraEntryForm from '../components/DharraEntryForm';
import { findTransactionModuleItem } from '../data/transactionModuleConfig';

/** VFP DO FORM dharra WITH 'D' — Production Dharra Records */
export default function Slide116Dharra({ apiBase, formData, userName, onPrev, onOpenChecklist }) {
  const entryMeta = findTransactionModuleItem('dharra-entry');

  return (
    <div className="slide voucher-entry-hub voucher-entry-hub--purchase">
      <div className="voucher-entry-hub__shell">
        <header className="voucher-entry-hub__head">
          <h2 className="voucher-entry-hub__title">{entryMeta?.title || 'Dharra Records'}</h2>
          <SessionInfoLine formData={formData} userName={userName} helpReportId="dharra-entry" />
        </header>
        <div className="voucher-entry-hub__body">
          <section className="voucher-entry-hub__primary">
            <DharraEntryForm apiBase={apiBase} formData={formData} userName={userName} onBack={onPrev} onOpenChecklist={onOpenChecklist} />
          </section>
        </div>
      </div>
    </div>
  );
}
