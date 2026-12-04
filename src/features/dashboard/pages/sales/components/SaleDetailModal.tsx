import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCashRegister,
  faUser,
  faReceipt,
  faImage,
  faTag,
  faRulerCombined,
  faPalette,
  faMoneyBillWave,
  faCircleCheck,
  faClock,
  faBan,
  faPlus,
} from "@fortawesome/free-solid-svg-icons";
import Modal from "../../../../../shared/components/Modal";
import { Input } from "../../../../../shared/components/Inputs/Input";
import { Select } from "../../../../../shared/components/Inputs/Select";
import { Button } from "../../../../../shared/components/Button";
import { Toast } from "../../../../../shared/utils/alerts";
import type {
  CashRegisterOption,
  PaymentMethodOption,
  SalePayload,
} from "../services/salesServices";

interface AddInstallmentPayload {
  cashRegisterId: number;
  paymentMethodId: number;
  userId: string;
  amount: number;
  receipt?: string | null;
  notes?: string | null;
}

interface SaleDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  sale: SalePayload | null;
  isLoading?: boolean;
  cashRegisters?: CashRegisterOption[];
  paymentMethods?: PaymentMethodOption[];
  defaultSellerId?: string;
  onAddPayment?: (saleId: string, payload: AddInstallmentPayload) => Promise<void>;
  isSubmittingPayment?: boolean;
}

export function SaleDetailModal({
  isOpen,
  onClose,
  sale,
  isLoading = false,
  cashRegisters = [],
  paymentMethods = [],
  defaultSellerId = "",
  onAddPayment,
  isSubmittingPayment = false,
}: SaleDetailModalProps) {
  const [cashRegisterId, setCashRegisterId] = useState<string>("");
  const [paymentMethodId, setPaymentMethodId] = useState<string>("");
  const [amount, setAmount] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(val);

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return "Sin fecha";
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "Sin fecha";
    return d.toLocaleString("es-CO", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Cálculos financieros y de cartera
  const summary = useMemo(() => {
    if (!sale) {
      return {
        totalUnits: 0,
        subtotal: 0,
        discountPct: 0,
        discountAmount: 0,
        vatPct: 0,
        vatAmount: 0,
        totalInvoice: 0,
        totalPaid: 0,
        pendingBalance: 0,
      };
    }

    const details = sale.saleDetails || [];
    const payments = sale.payments || [];

    const totalUnits = details.reduce((acc, d) => acc + (Number(d.quantity) || 0), 0);
    const subtotal = details.reduce(
      (acc, d) => acc + (Number(d.quantity) || 0) * (Number(d.unitPrice) || 0),
      0
    );

    const discountPct = Number(sale.discount) || 0;
    const discountAmount = subtotal * (discountPct / 100);
    const taxableBase = Math.max(0, subtotal - discountAmount);

    const vatPct = Number(sale.vat) || 0;
    const vatAmount = taxableBase * (vatPct / 100);
    const totalInvoice = Math.round(taxableBase + vatAmount);

    const totalPaid = payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const pendingBalance = Math.max(0, totalInvoice - totalPaid);

    return {
      totalUnits,
      subtotal,
      discountPct,
      discountAmount,
      vatPct,
      vatAmount,
      totalInvoice,
      totalPaid,
      pendingBalance,
    };
  }, [sale]);

  useEffect(() => {
    if (!isOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCashRegisterId(cashRegisters[0] ? String(cashRegisters[0].id) : "");
    setPaymentMethodId(paymentMethods[0] ? String(paymentMethods[0].id) : "");
    setAmount(summary.pendingBalance > 0 ? String(summary.pendingBalance) : "");
    setNotes("");
  }, [isOpen, cashRegisters, paymentMethods, summary.pendingBalance]);

  const handleRegisterInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sale || !onAddPayment) return;

    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount <= 0) {
      Toast.fire({ icon: "warning", title: "Ingresa un monto válido para el abono." });
      return;
    }
    if (numericAmount > summary.pendingBalance) {
      Toast.fire({
        icon: "warning",
        title: `El abono no puede superar el saldo pendiente (${formatCurrency(
          summary.pendingBalance
        )}).`,
      });
      return;
    }
    if (!cashRegisterId || !paymentMethodId) {
      Toast.fire({
        icon: "warning",
        title: "Selecciona la caja destino y el método de pago.",
      });
      return;
    }

    await onAddPayment(sale.id, {
      cashRegisterId: Number(cashRegisterId),
      paymentMethodId: Number(paymentMethodId),
      userId: defaultSellerId || sale.seller?.identityDocument || "",
      amount: numericAmount,
      notes: notes.trim() || null,
    });
  };

  const normStatus = (sale?.status || "").toLowerCase();
  const isCancelled = normStatus === "cancelada" || normStatus === "cancelado";
  const isDelivered = normStatus === "entregada" || normStatus === "completado";
  const canAddInstallment =
    Boolean(onAddPayment) && !isCancelled && summary.pendingBalance > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={sale ? `Factura #${sale.id.slice(0, 8)}` : "Detalle de Factura"}
      description="Consulta detallada de la factura, cliente, artículos vendidos y abonos en caja"
      icon={faCashRegister}
      size="2xl"
      footer={
        <div className="flex w-full items-center justify-end">
          <Button variant="primary" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <div className="size-10 rounded-full border-3 border-brand-royal/20 border-t-brand-royal animate-spin" />
          <p className="text-sm font-semibold text-app-muted">
            Cargando detalle de la factura...
          </p>
        </div>
      ) : !sale ? (
        <div className="py-12 text-center text-sm text-app-muted">
          No se encontró información para esta venta.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Fila superior: Estado + Modalidad + UUID */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-app-surface-alt/70 border border-app-border">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-app-muted">
                Estado de la Venta:
              </span>

              {isDelivered ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <FontAwesomeIcon icon={faCircleCheck} className="text-[11px]" />
                  {sale.status}
                </span>
              ) : isCancelled ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-xs font-bold text-rose-700 dark:text-rose-400">
                  <FontAwesomeIcon icon={faBan} className="text-[11px]" />
                  {sale.status}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <FontAwesomeIcon icon={faClock} className="text-[11px]" />
                  {sale.status}
                </span>
              )}

              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${sale.isCredit
                  ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  }`}
              >
                {sale.isCredit ? "Crédito / Abonos" : "Contado"}
              </span>
            </div>

            <div className="text-xs font-mono text-app-muted">
              UUID: <span className="font-bold text-app-text">{sale.id}</span>
            </div>
          </div>

          {/* Bloque de 2 Tarjetas: Cliente/Atención + Totales, Impuestos y Cartera */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Tarjeta 1: Información del Cliente y Atención */}
            <div className="p-4 rounded-2xl border border-app-border bg-app-surface flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 pb-2.5 border-b border-app-border/70 mb-3">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:bg-brand-sky/15 dark:text-brand-sky">
                    <FontAwesomeIcon icon={faUser} className="text-xs" />
                  </span>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-app-muted">
                    Información del Cliente y Atención
                  </h4>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-app-muted">Cliente:</span>
                    <span className="font-bold text-app-text text-right">
                      {sale.customer
                        ? `${sale.customer.firstName} ${sale.customer.lastName}`
                        : "Cliente General"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-app-muted">Documento / Cédula:</span>
                    <span className="font-mono font-bold text-app-text">
                      {sale.customer?.identityDocument || "N/A"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-app-muted">Vendedor:</span>
                    <span className="font-semibold text-app-text text-right">
                      {sale.seller
                        ? `${sale.seller.firstName} ${sale.seller.lastName}`
                        : "No asignado"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-app-muted">Canal:</span>
                    <span className="inline-flex items-center rounded-lg border border-blue-500/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:text-blue-400">
                      {sale.isDirectSale ? "Punto de Venta (POS)" : "Tienda Virtual"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-app-border/70 flex items-center justify-between text-xs">
                <span className="text-app-muted">Total de Artículos:</span>
                <span className="inline-flex items-center rounded-full bg-brand-royal/10 px-2.5 py-0.5 font-bold text-brand-royal dark:bg-brand-sky/20 dark:text-brand-sky">
                  {summary.totalUnits}{" "}
                  {summary.totalUnits === 1 ? "unidad" : "unidades"}
                </span>
              </div>
            </div>

            {/* Tarjeta 2: Totales, Impuestos y Cartera */}
            <div className="p-4 rounded-2xl border border-app-border bg-app-surface flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 pb-2.5 border-b border-app-border/70 mb-3">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                    <FontAwesomeIcon icon={faReceipt} className="text-xs" />
                  </span>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-app-muted">
                    Totales, Impuestos y Cartera
                  </h4>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-app-muted">Fecha de Venta:</span>
                    <span className="font-semibold text-app-text">
                      {formatDateTime(sale.saleDate)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-app-muted">Subtotal Artículos:</span>
                    <span className="font-bold text-app-text">
                      {formatCurrency(summary.subtotal)}
                    </span>
                  </div>

                  {summary.discountPct > 0 && (
                    <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Descuento ({summary.discountPct}%):</span>
                      <span className="font-semibold">
                        -{formatCurrency(summary.discountAmount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-app-muted">IVA ({summary.vatPct}%):</span>
                    <span className="font-semibold text-app-text">
                      {formatCurrency(summary.vatAmount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                    <span className="font-semibold">Total Abonado:</span>
                    <span className="font-bold">
                      {formatCurrency(summary.totalPaid)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                    <span className="font-semibold">Saldo Pendiente:</span>
                    <span className="font-bold">
                      {formatCurrency(summary.pendingBalance)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-app-border/70 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-app-muted">
                  TOTAL FACTURA:
                </span>
                <span className="text-lg font-black text-brand-royal dark:text-brand-sky">
                  {formatCurrency(summary.totalInvoice)}
                </span>
              </div>
            </div>
          </div>

          {/* Tabla: Artículos de la Venta */}
          <div className="rounded-2xl border border-app-border bg-app-surface overflow-hidden shadow-xs">
            <div className="p-4 border-b border-app-border/70 bg-app-surface-alt/20 flex items-center gap-2.5">
              <span className="flex size-7 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:bg-brand-sky/15 dark:text-brand-sky text-xs">
                <FontAwesomeIcon icon={faCashRegister} />
              </span>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-text">
                  Artículos de la Venta ({sale.saleDetails?.length || 0})
                </h4>
                <p className="text-[11px] text-app-muted">
                  Productos, tallas, colores e importes calculados
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-app-border/70 text-app-muted uppercase font-bold text-[10px] tracking-wider bg-app-surface-alt">
                    <th className="py-2.5 px-4 w-12 text-center">#</th>
                    <th className="py-2.5 px-4 min-w-60">Producto & Referencia</th>
                    <th className="py-2.5 px-4 text-center min-w-28">Color</th>
                    <th className="py-2.5 px-4 text-center min-w-24">Talla</th>
                    <th className="py-2.5 px-4 text-center w-24">Cantidad</th>
                    <th className="py-2.5 px-4 text-right min-w-32">Precio Unitario</th>
                    <th className="py-2.5 px-4 text-right min-w-32">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-app-border/60">
                  {(sale.saleDetails || []).map((detail, idx) => {
                    const variant = detail.variant;
                    const prodColor = variant?.productColor;
                    const product = prodColor?.product;
                    const imageUrl =
                      prodColor?.colorImages?.[0]?.image ||
                      prodColor?.image ||
                      product?.image ||
                      null;
                    const colorName = prodColor?.color?.name || "";
                    const colorHex = prodColor?.color?.hex;
                    const sizeNumber = variant?.size?.sizeNumber || "";

                    const itemSubtotal =
                      (Number(detail.quantity) || 0) * (Number(detail.unitPrice) || 0);

                    return (
                      <tr
                        key={detail.id || `${detail.variantId ?? idx}-${idx}`}
                        className="hover:bg-app-surface-alt/30 transition-colors"
                      >
                        <td className="py-3 px-4 text-center font-mono text-app-muted">
                          {idx + 1}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {imageUrl ? (
                              <img
                                src={imageUrl}
                                alt={product?.name || "Producto"}
                                className="size-10 rounded-xl object-cover border border-app-border shadow-2xs shrink-0 bg-app-surface-alt"
                              />
                            ) : (
                              <div className="size-10 rounded-xl border border-dashed border-app-border bg-app-surface-alt/60 flex items-center justify-center text-app-muted shrink-0">
                                <FontAwesomeIcon icon={faImage} className="text-xs" />
                              </div>
                            )}

                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-xs text-app-text truncate">
                                {product?.name || `Variante #${detail.variantId ?? idx + 1}`}
                              </span>
                              <div className="flex items-center gap-2 mt-0.5">
                                {product?.sku && (
                                  <span className="font-mono text-[10px] text-app-muted">
                                    SKU: {product.sku}
                                  </span>
                                )}
                                {detail.variantId && (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-brand-royal dark:text-brand-sky">
                                    <FontAwesomeIcon icon={faTag} className="text-[9px]" />
                                    Var #{detail.variantId}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-center">
                          {colorName ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-app-surface-alt border border-app-border/70 text-[11px] font-medium text-app-text">
                              {colorHex && (
                                <span
                                  className="size-3 rounded-full border border-black/15 shrink-0 shadow-2xs"
                                  style={{ backgroundColor: colorHex }}
                                />
                              )}
                              <span>{colorName}</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-app-muted flex items-center justify-center gap-1">
                              <FontAwesomeIcon icon={faPalette} className="text-[10px]" />
                              N/A
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center">
                          {sizeNumber ? (
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-app-text px-2.5 py-0.5 rounded-md bg-app-surface-alt border border-app-border">
                              <FontAwesomeIcon
                                icon={faRulerCombined}
                                className="text-[10px] text-app-muted"
                              />
                              {sizeNumber}
                            </span>
                          ) : (
                            <span className="text-[11px] text-app-muted">N/A</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center rounded-full bg-brand-royal/10 px-2.5 py-0.5 text-xs font-bold text-brand-royal dark:bg-brand-sky/20 dark:text-brand-sky">
                            {detail.quantity}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-right font-medium text-app-text">
                          {formatCurrency(Number(detail.unitPrice) || 0)}
                        </td>

                        <td className="py-3 px-4 text-right font-bold text-brand-royal dark:text-brand-sky">
                          {formatCurrency(itemSubtotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Sección: Pagos y Abonos en Caja */}
          <div className="rounded-2xl border border-app-border bg-app-surface overflow-hidden shadow-xs">
            <div className="p-4 border-b border-app-border/70 bg-app-surface-alt/20 flex items-center gap-2.5">
              <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 text-xs">
                <FontAwesomeIcon icon={faMoneyBillWave} />
              </span>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-text">
                  Pagos y Abonos en Caja ({sale.payments?.length || 0})
                </h4>
                <p className="text-[11px] text-app-muted">
                  Historial de recaudos y registro de nuevos abonos
                </p>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {(sale.payments || []).length === 0 ? (
                <p className="text-xs text-app-muted italic text-center py-2">
                  No se han registrado abonos para esta factura aún.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(sale.payments || []).map((pay, idx) => (
                    <div
                      key={pay.id || idx}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-app-border bg-app-surface-alt/40"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-bold text-app-text truncate">
                          {pay.paymentMethod?.method || "Pago"} ·{" "}
                          {pay.cashRegister?.name || "Caja Principal"}
                        </p>
                        <p className="text-[11px] text-app-muted">
                          {formatDateTime(pay.paymentDate)}
                        </p>
                        {pay.notes && (
                          <p className="text-[11px] italic text-app-muted truncate">
                            “{pay.notes}”
                          </p>
                        )}
                      </div>

                      <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 shrink-0">
                        {formatCurrency(Number(pay.amount) || 0)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Formulario para registrar nuevo abono cuando existe saldo pendiente */}
              {canAddInstallment && (
                <form
                  onSubmit={handleRegisterInstallment}
                  className="pt-4 border-t border-app-border/70 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-app-text">
                      Registrar Nuevo Abono
                    </span>
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      Saldo pendiente: {formatCurrency(summary.pendingBalance)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <Select
                      label="Caja Destino"
                      value={cashRegisterId}
                      onChange={(e) => setCashRegisterId(e.target.value)}
                      options={
                        cashRegisters.length > 0
                          ? cashRegisters.map((cr) => ({
                            value: String(cr.id),
                            label: cr.name,
                          }))
                          : [{ value: "", label: "Sin cajas activas" }]
                      }
                    />

                    <Select
                      label="Método de Pago"
                      value={paymentMethodId}
                      onChange={(e) => setPaymentMethodId(e.target.value)}
                      options={
                        paymentMethods.length > 0
                          ? paymentMethods.map((pm) => ({
                            value: String(pm.id),
                            label: pm.method,
                          }))
                          : [{ value: "", label: "Sin métodos" }]
                      }
                    />

                    <Input
                      type="number"
                      label="Monto del Abono ($)"
                      min={1}
                      max={summary.pendingBalance}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 items-end">
                    <div className="w-full sm:flex-1">
                      <Input
                        label="Observaciones (Opcional)"
                        placeholder="Ej. Abono en efectivo o transferencia"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      icon={faPlus}
                      disabled={isSubmittingPayment}
                    >
                      {isSubmittingPayment ? "Registrando..." : "Registrar Abono"}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default SaleDetailModal;