/** The `seller_*` columns of a `documents` row: the seller as it was on the day the receipt was issued. */
export interface SellerColumns {
  seller_name: string | null;
  seller_branch: string | null;
  seller_branch_code: string | null;
  seller_address: string | null;
  seller_tax_id: string | null;
}

export interface SellerLines {
  name: string | null;
  branch: string | null;
  /** Revenue Department code: 00000 is the head office, any other code a branch. */
  branchKind: "head" | "branch" | null;
  branchCode: string | null;
  address: string | null;
  taxId: string | null;
}

const text = (v: string | null) => v?.trim() || null;

/** Seller lines of a receipt; null = the receipt does not have it, so nothing is printed for it. */
export function sellerLines(doc: SellerColumns): SellerLines {
  const code = text(doc.seller_branch_code);
  return {
    name: text(doc.seller_name),
    branch: text(doc.seller_branch),
    branchKind: code === null ? null : code === "00000" ? "head" : "branch",
    branchCode: code,
    address: text(doc.seller_address),
    taxId: text(doc.seller_tax_id),
  };
}
