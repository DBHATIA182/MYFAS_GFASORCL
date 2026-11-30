import React from 'react';
import SessionInfoLine from '../components/SessionInfoLine';
import SessionToolbarChrome from '../components/SessionToolbarChrome';
import JobBillEntryForm from '../components/JobBillEntryForm';

/** VFP DO FORM JOBBILL WITH 'JB'. */
export default function Slide114JobWorkSaleBill({ apiBase, formData, userName, onPrev }) {
  return (
    <div className="slide voucher-entry-hub voucher-entry-hub--sale">
      <div className="voucher-entry-hub__shell">
        <header className="voucher-entry-hub__head voucher-entry-hub__head--purchase-compact">
          <SessionInfoLine
            formData={formData}
            userName={userName}
            actions={
              <>
                <h2 className="voucher-entry-hub__screen-title">Job Work Sale Bill</h2>
                <SessionToolbarChrome helpReportId="job-work-sale-bill" />
              </>
            }
          />
        </header>
        <div className="voucher-entry-hub__body voucher-entry-hub__body--flush">
          <JobBillEntryForm apiBase={apiBase} formData={formData} userName={userName} onBack={onPrev} />
        </div>
      </div>
    </div>
  );
}
