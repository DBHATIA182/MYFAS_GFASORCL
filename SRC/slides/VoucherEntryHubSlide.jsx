import React from 'react';
import SessionInfoLine from '../components/SessionInfoLine';
import SessionToolbarChrome from '../components/SessionToolbarChrome';
import CashVoucherEntryForm from '../components/CashVoucherEntryForm';
import { findTransactionModuleItem } from '../data/transactionModuleConfig';
import { getVoucherEntryConfigByEntryId } from '../data/voucherEntryTypeConfig';

/**
 * Shared hub for cash / bank / journal voucher entry screens.
 * @param {{ apiBase: string, formData: object, userName: string, onPrev: () => void, onOpenAction: (id: string) => void, entryId: string, hubClassSuffix?: string }} props
 */
export default function VoucherEntryHubSlide({
  apiBase,
  formData,
  userName,
  onPrev,
  onOpenAction,
  entryId,
  hubClassSuffix = 'cash',
}) {
  const cfg = getVoucherEntryConfigByEntryId(entryId);
  const entryMeta = findTransactionModuleItem(entryId);
  const screenTitle = entryMeta?.title || cfg.title;

  return (
    <div className={`slide voucher-entry-hub voucher-entry-hub--${hubClassSuffix}`}>
      <div className="voucher-entry-hub__shell">
        <header className="voucher-entry-hub__head voucher-entry-hub__head--purchase-compact">
          <SessionInfoLine
            formData={formData}
            userName={userName}
            actions={
              <>
                <h2 className="voucher-entry-hub__screen-title">{screenTitle}</h2>
                <SessionToolbarChrome helpReportId={cfg.helpReportId} />
              </>
            }
          />
        </header>

        <div className="voucher-entry-hub__body">
          <section className="voucher-entry-hub__primary" aria-labelledby={`${entryId}-heading`}>
            <h3 id={`${entryId}-heading`} className="voucher-entry-hub__section-label">
              Voucher entry
            </h3>
            <CashVoucherEntryForm
              apiBase={apiBase}
              formData={formData}
              userName={userName}
              onBack={onPrev}
              vrType={cfg.vrType}
              onOpenChecklist={
                cfg.checklistActionId && onOpenAction
                  ? () => onOpenAction(cfg.checklistActionId)
                  : undefined
              }
            />
          </section>
        </div>
      </div>
    </div>
  );
}
