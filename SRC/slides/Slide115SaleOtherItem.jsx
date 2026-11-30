import React from 'react';
import SessionInfoLine from '../components/SessionInfoLine';
import SessionToolbarChrome from '../components/SessionToolbarChrome';
import SaleExtraEntryForm from '../components/SaleExtraEntryForm';

/** VFP DO FORM SALE_EXTRA WITH 'SX'. */
export default function Slide115SaleOtherItem({ apiBase, formData, userName, onPrev }) {
  return (
    <div className="slide voucher-entry-hub voucher-entry-hub--sale">
      <div className="voucher-entry-hub__shell">
        <header className="voucher-entry-hub__head voucher-entry-hub__head--purchase-compact">
          <SessionInfoLine
            formData={formData}
            userName={userName}
            actions={
              <>
                <h2 className="voucher-entry-hub__screen-title">Sale Other Item</h2>
                <SessionToolbarChrome helpReportId="sale-other-item" />
              </>
            }
          />
        </header>
        <div className="voucher-entry-hub__body voucher-entry-hub__body--flush">
          <SaleExtraEntryForm apiBase={apiBase} formData={formData} userName={userName} onBack={onPrev} />
        </div>
      </div>
    </div>
  );
}
