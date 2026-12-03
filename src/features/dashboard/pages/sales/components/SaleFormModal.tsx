import { useEffect, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faPlus,
  faTrashCan,
  faCartPlus,
  faCashRegister,
  faUser,
  faReceipt,
  faImage,
  faTag,
  faRulerCombined,
  faPalette,
  faMoneyBillWave,
} from "@fortawesome/free-solid-svg-icons";
import Modal from "../../../../../shared/components/Modal";
import { Input } from "../../../../../shared/components/Inputs/Input";
import { Select } from "../../../../../shared/components/Inputs/Select";
import { Button } from "../../../../../shared/components/Button";
import { Toast } from "../../../../../shared/utils/alerts";
import {
  getCustomersForSale,
  getProductsForSale,
  type CashRegisterOption,
  type CreateSalePayload,
  type PaymentMethodOption,
  type ProductForSaleItem,
  type SaleUserSummary,
} from "../services/salesServices";

interface FlattenedVariantOption {
  variantId: number;
  label: string;
  productName: string;
  sku?: string | null;
  colorName: string;
  colorHex?: string;
  sizeNumber: string;
  imageUrl?: string | null;
  unitPrice: number;
  currentStock: number;
}

interface SaleFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  cashRegisters: CashRegisterOption[];
  paymentMethods: PaymentMethodOption[];
  defaultSellerId: string;
  onSubmit: (payload: CreateSalePayload) => Promise<void>;
  isLoading: boolean;
}

export function SaleFormModal({
  isOpen,
  onClose,
  cashRegisters,
  paymentMethods,
  defaultSellerId,
  onSubmit,
  isLoading,
}: SaleFormModalProps) {
  const [customers, setCustomers] = useState<SaleUserSummary[]>([]);
  const [products, setProducts] = useState<ProductForSaleItem[]>([]);
  const [isLoadingCatalogs, setIsLoadingCatalogs] = useState<boolean>(false);

  // Campos de Sale
  const [customerId, setCustomerId] = useState<string>("");
  const [sellerId, setSellerId] = useState<string>("");
  const [discount, setDiscount] = useState<string>("0");
  const [vat, setVat] = useState<string>("19");
  const [isCredit, setIsCredit] = useState<boolean>(false);

  // Campos de Payment (abono o pago inicial)
  const [cashRegisterId, setCashRegisterId] = useState<string>("");
  const [paymentMethodId, setPaymentMethodId] = useState<string>("");
  const [initialAmount, setInitialAmount] = useState<string>("");
  const [paymentNotes, setPaymentNotes] = useState<string>("");

  // Selector de producto
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [quantityToAdd, setQuantityToAdd] = useState<string>("1");
  const [cartItems, setCartItems] = useState<
    { variantId: number; quantity: number; unitPrice: number }[]
  >([]);

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("es-CO", {
      style: "currency",
      currency: "COP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);

  // Aplanar productos -> colores -> tallas con stock > 0
  const availableVariants = useMemo<FlattenedVariantOption[]>(() => {
    const list: FlattenedVariantOption[] = [];
    for (const prod of products) {
      const basePrice = Number(prod.salePrice) || 0;
      for (const pc of prod.productColors || []) {
        const refImage =
          (pc as { colorImages?: { image: string }[] }).colorImages?.[0]?.image ||
          prod.image ||
          null;

        for (const v of pc.productVariants || []) {
          if (v.currentStock > 0) {
            list.push({
              variantId: v.id,
              productName: prod.name,
              sku: prod.sku,
              colorName: pc.color?.name || "",
              colorHex: pc.color?.hex,
              sizeNumber: v.size?.sizeNumber || "",
              imageUrl: refImage,
              unitPrice: basePrice,
              currentStock: v.currentStock,
              label: `${prod.name} (${pc.color?.name || "Único"} · Talla ${
                v.size?.sizeNumber || "-"
              }) — ${formatCurrency(basePrice)} [Stock: ${v.currentStock}]`,
            });
          }
        }
      }
    }
    return list;
  }, [products]);

  // Cargar clientes y productos desde GET /sales/customers y GET /sales/products al abrir
  useEffect(() => {
    if (!isOpen) return;

    const loadCatalogs = async () => {
      try {
        setIsLoadingCatalogs(true);
        const [custRes, prodRes] = await Promise.all([
          getCustomersForSale(""),
          getProductsForSale(""),
        ]);
        const loadedCustomers = custRes.data.customers || [];
        const loadedProducts = prodRes.data.products || [];

        setCustomers(loadedCustomers);
        setProducts(loadedProducts);
        setCustomerId(loadedCustomers[0]?.identityDocument || "");
        setSellerId(defaultSellerId || loadedCustomers[0]?.identityDocument || "");
      } catch {
        Toast.fire({
          icon: "error",
          title: "No se pudieron cargar clientes o productos disponibles.",
        });
      } finally {
        setIsLoadingCatalogs(false);
      }
    };

    setDiscount("0");
    setVat("19");
    setIsCredit(false);
    setCashRegisterId(cashRegisters[0] ? String(cashRegisters[0].id) : "");
    setPaymentMethodId(paymentMethods[0] ? String(paymentMethods[0].id) : "");
    setInitialAmount("");
    setPaymentNotes("");
    setSelectedVariantId("");
    setQuantityToAdd("1");
    setCartItems([]);

    loadCatalogs();
  }, [isOpen, cashRegisters, paymentMethods, defaultSellerId]);

  useEffect(() => {
    if (availableVariants.length > 0 && !selectedVariantId) {
      setSelectedVariantId(String(availableVariants[0].variantId));
    }
  }, [availableVariants, selectedVariantId]);

  const handleAddItem = () => {
    const vId = Number(selectedVariantId);
    const qty = Number(quantityToAdd);

    if (!vId || qty <= 0) {
      Toast.fire({ icon: "warning", title: "Selecciona una referencia y cantidad válida." });
      return;
    }

    const variantObj = availableVariants.find((v) => v.variantId === vId);
    if (!variantObj) return;

    const existingIdx = cartItems.findIndex((i) => i.variantId === vId);
    const currentQty = existingIdx >= 0 ? cartItems[existingIdx].quantity : 0;

    if (currentQty + qty > variantObj.currentStock) {
      Toast.fire({
        icon: "warning",
        title: `Stock insuficiente. Disponible: ${variantObj.currentStock} unidades.`,
      });
      return;
    }

    if (existingIdx >= 0) {
      setCartItems((prev) =>
        prev.map((item, idx) =>
          idx === existingIdx ? { ...item, quantity: item.quantity + qty } : item
        )
      );
    } else {
      setCartItems((prev) => [
        ...prev,
        { variantId: vId, quantity: qty, unitPrice: variantObj.unitPrice },
      ]);
    }
    setQuantityToAdd("1");
  };

  const handleRemoveItem = (variantId: number) => {
    setCartItems((prev) => prev.filter((item) => item.variantId !== variantId));
  };

  const totals = useMemo(() => {
    const totalUnits = cartItems.reduce((acc, i) => acc + i.quantity, 0);
    const subtotal = cartItems.reduce((acc, i) => acc + i.quantity * i.unitPrice, 0);
    const discountPct = Math.min(100, Math.max(0, Number(discount) || 0));
    const vatPct = Math.max(0, Number(vat) || 0);

    const discountAmount = subtotal * (discountPct / 100);
    const taxableBase = Math.max(0, subtotal - discountAmount);
    const vatAmount = taxableBase * (vatPct / 100);
    const total = Math.round(taxableBase + vatAmount);

    return { totalUnits, subtotal, discountPct, discountAmount, vatPct, vatAmount, total };
  }, [cartItems, discount, vat]);

  // Si es venta de contado, sincronizar automáticamente el monto de pago con el total
  useEffect(() => {
    if (!isCredit) {
      setInitialAmount(totals.total > 0 ? String(totals.total) : "");
    }
  }, [isCredit, totals.total]);

  const paidNow = Number(initialAmount) || 0;
  const pendingBalance = Math.max(0, totals.total - paidNow);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!customerId) {
      Toast.fire({ icon: "warning", title: "Selecciona un cliente para la venta." });
      return;
    }
    if (!sellerId) {
      Toast.fire({ icon: "warning", title: "Selecciona el vendedor responsable." });
      return;
    }
    if (cartItems.length === 0) {
      Toast.fire({ icon: "warning", title: "Agrega al menos un producto a la venta." });
      return;
    }

    if (!isCredit && paidNow < totals.total) {
      Toast.fire({
        icon: "warning",
        title: "En ventas de contado el pago debe cubrir el total de la factura.",
      });
      return;
    }

    if (paidNow > 0 && (!cashRegisterId || !paymentMethodId)) {
      Toast.fire({
        icon: "warning",
        title: "Selecciona la caja y el método de pago para registrar el ingreso.",
      });
      return;
    }

    const payload: CreateSalePayload = {
      saleInfo: {
        customerId,
        userId: sellerId,
        discount: Math.min(100, Math.max(0, Number(discount) || 0)),
        isCredit,
        isDirectSale: true,
        vat: Math.max(0, Number(vat) || 0),
        status: isCredit && paidNow < totals.total ? "Pendiente" : "Entregada",
      },
      saleDetails: cartItems,
      ...(paidNow > 0
        ? {
            initialPayment: {
              cashRegisterId: Number(cashRegisterId),
              userId: sellerId,
              paymentMethodId: Number(paymentMethodId),
              amount: paidNow,
              notes: paymentNotes.trim() || null,
            },
          }
        : {}),
    };

    await onSubmit(payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Registrar Nueva Venta"
      description="Completa los datos del cliente, referencias vendidas y el recaudo en caja"
      icon={faCashRegister}
      size="2xl"
      footer={
        <div className="flex w-full items-center justify-between sm:justify-end gap-3">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={faCartPlus}
            onClick={handleSubmit}
            disabled={isLoading || cartItems.length === 0}
          >
            {isLoading
              ? "Registrando..."
              : `Confirmar Venta (${formatCurrency(totals.total)})`}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Fila superior: Modalidad + Canal + Estado resultante (igual a SaleDetailModal) */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-app-surface-alt/70 border border-app-border">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-app-muted">
              Configuración de Venta:
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold border ${
                isCredit
                  ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300"
              }`}
            >
              {isCredit ? "Crédito / Abonos" : "Contado"}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
              Punto de Venta (POS)
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-app-muted">Artículos en carrito:</span>
            <span className="inline-flex items-center rounded-full bg-brand-royal/10 px-2.5 py-0.5 font-bold text-brand-royal dark:bg-brand-sky/20 dark:text-brand-sky">
              {totals.totalUnits} {totals.totalUnits === 1 ? "unidad" : "unidades"}
            </span>
          </div>
        </div>

        {/* Bloque de 2 Tarjetas: Cliente/Atención + Condiciones y Resumen Financiero */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Tarjeta 1: Información del Cliente y Atención */}
          <div className="p-4 rounded-2xl border border-app-border bg-app-surface flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-2 pb-2.5 border-b border-app-border/70 mb-3">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:bg-brand-sky/15 dark:text-brand-sky">
                  <FontAwesomeIcon icon={faUser} className="text-xs" />
                </span>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-muted">
                  Información del Cliente y Atención
                </h4>
              </div>

              <div className="space-y-3">
                <Select
                  label="Cliente *"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  options={
                    isLoadingCatalogs
                      ? [{ value: "", label: "Cargando clientes..." }]
                      : customers.length > 0
                      ? customers.map((c) => ({
                          value: c.identityDocument,
                          label: `${c.firstName} ${c.lastName} (${c.identityDocument})`,
                        }))
                      : [{ value: "", label: "No hay clientes activos" }]
                  }
                />

                <Select
                  label="Vendedor Responsable *"
                  value={sellerId}
                  onChange={(e) => setSellerId(e.target.value)}
                  options={
                    customers.length > 0
                      ? customers.map((u) => ({
                          value: u.identityDocument,
                          label: `${u.firstName} ${u.lastName} (${u.identityDocument})`,
                        }))
                      : [{ value: "", label: "Sin usuarios disponibles" }]
                  }
                />

                <Select
                  label="Modalidad de Venta"
                  value={isCredit ? "credit" : "cash"}
                  onChange={(e) => setIsCredit(e.target.value === "credit")}
                  options={[
                    { value: "cash", label: "Contado (Pago inmediato)" },
                    { value: "credit", label: "Crédito / Abonos" },
                  ]}
                />
              </div>
            </div>
          </div>

          {/* Tarjeta 2: Impuestos, Descuento y Resumen Financiero */}
          <div className="p-4 rounded-2xl border border-app-border bg-app-surface flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 pb-2.5 border-b border-app-border/70 mb-3">
                <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
                  <FontAwesomeIcon icon={faReceipt} className="text-xs" />
                </span>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-muted">
                  Totales, Impuestos y Descuentos
                </h4>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-3">
                <Input
                  type="number"
                  label="Descuento (%)"
                  min={0}
                  max={100}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
                <Input
                  type="number"
                  label="IVA (%)"
                  min={0}
                  max={100}
                  value={vat}
                  onChange={(e) => setVat(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 text-xs pt-2 border-t border-app-border/60">
                <div className="flex items-center justify-between">
                  <span className="text-app-muted">Subtotal Artículos:</span>
                  <span className="font-semibold text-app-text">
                    {formatCurrency(totals.subtotal)}
                  </span>
                </div>
                {totals.discountPct > 0 && (
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                    <span>Descuento ({totals.discountPct}%):</span>
                    <span className="font-semibold">
                      -{formatCurrency(totals.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-app-muted">IVA ({totals.vatPct}%):</span>
                  <span className="font-medium text-app-text">
                    {formatCurrency(totals.vatAmount)}
                  </span>
                </div>
                {isCredit && totals.total > 0 && (
                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                    <span>Saldo Pendiente Estimado:</span>
                    <span className="font-bold">
                      {formatCurrency(pendingBalance)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-app-border/70 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-app-muted">
                Total Factura:
              </span>
              <span className="text-lg font-black text-brand-royal dark:text-brand-sky">
                {formatCurrency(totals.total)}
              </span>
            </div>
          </div>
        </div>

        {/* Sección de Selección y Tabla de Artículos (mismo estilo que SaleDetailModal) */}
        <div className="rounded-2xl border border-app-border bg-app-surface overflow-hidden shadow-xs">
          <div className="p-4 border-b border-app-border/70 bg-app-surface-alt/20 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-brand-royal/10 text-brand-royal dark:bg-brand-sky/15 dark:text-brand-sky text-xs">
                  <FontAwesomeIcon icon={faCashRegister} />
                </span>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-app-text">
                    Artículos de la Venta ({cartItems.length})
                  </h4>
                  <p className="text-[11px] text-app-muted">
                    Selecciona referencias con stock disponible para agregar a la factura
                  </p>
                </div>
              </div>
            </div>

            {/* Barra de selección rápida */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end pt-1">
              <div className="sm:col-span-8">
                <Select
                  label="Referencia / Talla con Stock"
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(e.target.value)}
                  options={
                    isLoadingCatalogs
                      ? [{ value: "", label: "Cargando inventario disponible..." }]
                      : availableVariants.length > 0
                      ? availableVariants.map((v) => ({
                          value: String(v.variantId),
                          label: v.label,
                        }))
                      : [{ value: "", label: "No hay variantes con stock disponible" }]
                  }
                />
              </div>

              <div className="sm:col-span-2">
                <Input
                  type="number"
                  label="Cantidad"
                  min={1}
                  value={quantityToAdd}
                  onChange={(e) => setQuantityToAdd(e.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <Button
                  type="button"
                  variant="primary"
                  icon={faPlus}
                  onClick={handleAddItem}
                  className="w-full"
                  disabled={availableVariants.length === 0}
                >
                  Añadir
                </Button>
              </div>
            </div>
          </div>

          {/* Tabla idéntica a SaleDetailModal */}
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-app-border/70 text-app-muted uppercase font-bold text-[10px] tracking-wider bg-app-surface-alt">
                  <th className="py-2.5 px-4 w-12 text-center">#</th>
                  <th className="py-2.5 px-4 min-w-60">Producto & Referencia</th>
                  <th className="py-2.5 px-4 text-center min-w-28">Color</th>
                  <th className="py-2.5 px-4 text-center min-w-24">Talla</th>
                  <th className="py-2.5 px-4 text-center w-24">Cantidad</th>
                  <th className="py-2.5 px-4 text-right min-w-32">Precio Unitario</th>
                  <th className="py-2.5 px-4 text-right min-w-32">Subtotal</th>
                  <th className="py-2.5 px-4 text-center w-16">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-app-border/60">
                {cartItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-app-muted">
                      Aún no has agregado productos a esta venta.
                    </td>
                  </tr>
                ) : (
                  cartItems.map((item, idx) => {
                    const v = availableVariants.find(
                      (x) => x.variantId === item.variantId
                    );
                    const itemSubtotal = item.quantity * item.unitPrice;

                    return (
                      <tr
                        key={item.variantId}
                        className="hover:bg-app-surface-alt/30 transition-colors"
                      >
                        <td className="py-3 px-4 text-center font-mono text-app-muted">
                          {idx + 1}
                        </td>

                        {/* Imagen + Nombre de Producto */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {v?.imageUrl ? (
                              <img
                                src={v.imageUrl}
                                alt={v.productName}
                                className="size-10 rounded-xl object-cover border border-app-border shadow-2xs shrink-0 bg-app-surface-alt"
                              />
                            ) : (
                              <div className="size-10 rounded-xl border border-dashed border-app-border bg-app-surface-alt/60 flex items-center justify-center text-app-muted shrink-0">
                                <FontAwesomeIcon icon={faImage} className="text-xs" />
                              </div>
                            )}

                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-xs text-app-text truncate">
                                {v?.productName || `Variante #${item.variantId}`}
                              </span>
                              <div className="flex items-center gap-2 mt-0.5">
                                {v?.sku && (
                                  <span className="font-mono text-[10px] text-app-muted">
                                    SKU: {v.sku}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-brand-royal dark:text-brand-sky">
                                  <FontAwesomeIcon icon={faTag} className="text-[9px]" />
                                  Var #{item.variantId}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Color */}
                        <td className="py-3 px-4 text-center">
                          {v?.colorName ? (
                            <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-app-surface-alt border border-app-border/70 text-[11px] font-medium text-app-text">
                              {v.colorHex && (
                                <span
                                  className="size-3 rounded-full border border-black/10 shrink-0 shadow-2xs"
                                  style={{ backgroundColor: v.colorHex }}
                                />
                              )}
                              <span>{v.colorName}</span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-app-muted flex items-center justify-center gap-1">
                              <FontAwesomeIcon icon={faPalette} className="text-[10px]" />
                              N/A
                            </span>
                          )}
                        </td>

                        {/* Talla */}
                        <td className="py-3 px-4 text-center">
                          {v?.sizeNumber ? (
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-app-text px-2 py-0.5 rounded-md bg-app-surface-alt border border-app-border">
                              <FontAwesomeIcon
                                icon={faRulerCombined}
                                className="text-[10px] text-app-muted"
                              />
                              {v.sizeNumber}
                            </span>
                          ) : (
                            <span className="text-[11px] text-app-muted">N/A</span>
                          )}
                        </td>

                        {/* Cantidad */}
                        <td className="py-3 px-4 text-center">
                          <span className="inline-flex items-center justify-center rounded-full bg-brand-royal/10 px-2.5 py-0.5 text-xs font-bold text-brand-royal dark:bg-brand-sky/20 dark:text-brand-sky">
                            {item.quantity}
                          </span>
                        </td>

                        {/* Precio Unitario */}
                        <td className="py-3 px-4 text-right font-medium text-app-text">
                          {formatCurrency(item.unitPrice)}
                        </td>

                        {/* Subtotal */}
                        <td className="py-3 px-4 text-right font-bold text-brand-royal dark:text-brand-sky">
                          {formatCurrency(itemSubtotal)}
                        </td>

                        {/* Quitar */}
                        <td className="py-3 px-4 text-center">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            icon={faTrashCan}
                            onClick={() => handleRemoveItem(item.variantId)}
                            title="Quitar artículo"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sección de Pago / Abono en Caja (misma tarjeta estructurada que SaleDetailModal) */}
        <div className="rounded-2xl border border-app-border bg-app-surface overflow-hidden shadow-xs">
          <div className="p-4 border-b border-app-border/70 flex items-center justify-between bg-app-surface-alt/20">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 text-xs">
                <FontAwesomeIcon icon={faMoneyBillWave} />
              </span>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-app-text">
                  {isCredit ? "Abono Inicial en Caja (Opcional)" : "Recaudo en Caja *"}
                </h4>
                <p className="text-[11px] text-app-muted">
                  {isCredit
                    ? "Puedes registrar un abono inicial o dejar el saldo completo a crédito"
                    : "Ingreso inmediato del valor total de la factura"}
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 space-y-3">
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
                label={isCredit ? "Monto Abono ($)" : "Monto Recibido ($)"}
                min={0}
                max={totals.total || undefined}
                value={initialAmount}
                onChange={(e) => setInitialAmount(e.target.value)}
                disabled={!isCredit}
              />
            </div>

            <Input
              label="Observaciones del Pago (Opcional)"
              placeholder="Ej. Pago en efectivo o transferencia Nequi"
              value={paymentNotes}
              onChange={(e) => setPaymentNotes(e.target.value)}
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export default SaleFormModal;