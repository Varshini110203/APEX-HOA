"""
Helper utilities for database operations and data conversion.
Provides compatibility layer between MongoDB and SQLAlchemy.
"""

import json
from typing import Any, Dict, List, Optional
from datetime import datetime
from sqlalchemy.orm import Session, object_session
from sqlalchemy import func
from common.models.db_models import (
    Invoice, InvoiceStatusHistory, InvoiceApprovedBy, 
    InvoiceAssignedApprover, User, InvoiceStatusEnum
)
from common.config.settings import settings


def get_status_label(invoice: Invoice, db: Session = None) -> str:
    """Get human-readable status label for an invoice."""
    status = invoice.status.value if hasattr(invoice.status, 'value') else str(invoice.status)
    level = invoice.current_approver_level

    if status != "waiting_approval":
        erp_name = "Zoho" if settings.TOOL.lower() == "zoho" else "Sage"
        label_map = {
            "approved": "Approved",
            "pending": "Pending",
            "rejected": "Rejected",
            "processed": "Processed",
            "waiting_coding": "Waiting For Coding",
            "waiting_hoa_approval": "Waiting HOA Approval",
            "waiting_ap_approval": "Waiting AP Approval",
            "sage_posted": f"Posted to {erp_name}",
            "sage_post_failed": f"{erp_name} Post Failed",
            "processed_payment": "Processed Payment",
            "paid": "Cleared",
            "paid_payment": "Cleared",
            "request_closed": "Request Closed",
            "reworked": "Reworked",
            "archived": "Archived",
        }
        return label_map.get(status, status)

    # For waiting_approval, determine specific level label
    if not db:
        db = object_session(invoice)
    
    if not db:
        return f"Waiting for approver {level}" if level else "Waiting for approval"

    # Get max level and current level config
    max_level = None

    if invoice.assigned_approvers_list:
        # Use already loaded relationship for performance
        max_level = max((a.sequence_order for a in invoice.assigned_approvers_list), default=None)
    else:
        # Fallback to DB query if relationship not loaded
        if not db:
            db = object_session(invoice)
        
        if db:
            max_level = db.query(func.max(InvoiceAssignedApprover.sequence_order)).filter(
                InvoiceAssignedApprover.invoice_id == invoice.id
            ).scalar()

    breakdown = {}
    if invoice.approver_breakdown:
        try:
            breakdown = json.loads(invoice.approver_breakdown) if isinstance(invoice.approver_breakdown, str) else invoice.approver_breakdown
        except:
            pass

    has_posting = breakdown.get("has_posting_approver", False)
    has_threshold = breakdown.get("has_threshold_approver", False)

    if max_level:
        posting_level = max_level if has_posting else None
        threshold_level = None
        if has_threshold:
            threshold_level = (max_level - 1) if has_posting else max_level
            
        if posting_level and level == posting_level:
            return "Waiting for posting approver"
            
        # Per user request: Level 1 and 2 always show as "Waiting for approver N"
        if level in [1, 2]:
            return f"Waiting for approver {level}"
            
        if threshold_level and level == threshold_level:
            return "Waiting for threshold approver"

    return f"Waiting for approver {level}"


def serialize_json_field(data: Any) -> Optional[str]:
    """Convert Python object to JSON string for database storage"""
    if data is None:
        return None
    if isinstance(data, str):
        return data
    return json.dumps(data, default=str)


def deserialize_json_field(json_str: Optional[str]) -> Any:
    """Convert JSON string from database to Python object"""
    if json_str is None:
        return None
    if isinstance(json_str, dict) or isinstance(json_str, list):
        return json_str
    try:
        return json.loads(json_str)
    except (json.JSONDecodeError, TypeError):
        return json_str


def invoice_to_dict(invoice: Invoice, include_relationships: bool = True, minimal: bool = False, user_map: Dict[str, str] = None) -> Dict[str, Any]:
    """
    Convert SQLAlchemy Invoice model to dictionary (MongoDB-like format).
    This provides backward compatibility with existing frontend code.
    """
    result = {
        "id": str(invoice.id),
        "_id": str(invoice.id),  # For backward compatibility
        "request_id": getattr(invoice, "request_id", None),
        "filename": invoice.filename,
        "original_filename": invoice.original_filename,
        "file_path": invoice.file_path,
        "uploaded_by": invoice.uploaded_by,
        "status": invoice.status.value if hasattr(invoice.status, 'value') else invoice.status,
        "entity": invoice.entity,
        "vendor_id": invoice.vendor_id,
        "vendor_code": getattr(invoice, "vendor_code", None) or invoice.vendor_id,
        "vendor_name": invoice.vendor_name,
        "invoice_number": invoice.invoice_number,
        "reference_number": getattr(invoice, "reference_number", None),
        "payment_terms": getattr(invoice, "payment_terms", None),
        "payment_method": getattr(invoice, "payment_method", None),
        "any_fee_applicable": getattr(invoice, "any_fee_applicable", None),
        "fee_amount": float(invoice.fee_amount) if getattr(invoice, "fee_amount", None) else None,
        "expense_type": getattr(invoice, "expense_type", None),
        "payment_reference": getattr(invoice, "payment_reference", None),
        "expense_category": getattr(invoice, "expense_category", None),
        "loan_number": getattr(invoice, "loan_number", None),
        "print_check_as": getattr(invoice, "print_check_as", None),
        "hoa_type": getattr(invoice, "hoa_type", None),
        "mailing_address": getattr(invoice, "mailing_address", None),
        "processed_date": getattr(invoice, "processed_date", None),
        "cleared_date": getattr(invoice, "cleared_date", None),
        "azure_vendor_name": invoice.azure_vendor_name,
        "line_grouping": invoice.line_grouping,
        "exchange_rate": float(invoice.exchange_rate) if invoice.exchange_rate else None,
        "confidence_score": invoice.confidence_score,
        "uploaded_at": invoice.uploaded_at,
        "processed_at": invoice.processed_at,
        "total_amount": float(invoice.total_amount) if invoice.total_amount else None,
        "amount_due": float(invoice.amount_due) if invoice.amount_due else None,
        "invoice_date": invoice.invoice_date,
        "due_date": invoice.due_date,
        "posting_date": invoice.posting_date if invoice.posting_date else (invoice.uploaded_at.date() if invoice.uploaded_at else None),
        "updated_at": invoice.updated_at,
        "required_approvers": invoice.required_approvers,
        "current_approver_level": invoice.current_approver_level,
        "status_label": get_status_label(invoice),
        "is_editing_enabled": getattr(invoice, "is_editing_enabled", False),
        "editing_enabled_by": getattr(invoice, "editing_enabled_by", None),
    }
    
    # Conditionally include JSON fields (avoid heavy parsing in list views)
    json_fields = {
        "extracted_data": invoice.extracted_data,
        "vendor_details": invoice.vendor_details,
        "processing_steps": invoice.processing_steps,
        "validation_results": invoice.validation_results,
        "duplicate_info": invoice.duplicate_info,
        "original_items": invoice.original_items,
        "approver_breakdown": invoice.approver_breakdown,
        "gl_summary": invoice.gl_summary,
        "attachments": invoice.attachments,
    }

    for field, value in json_fields.items():
        if minimal:
            # In minimal mode, only include basic info if it's already a dict or just skip
            # For backward compatibility, we might need some fields even in minimal mode
            if field in ["extracted_data"]:
                 result[field] = deserialize_json_field(value)
            else:
                 result[field] = None
        else:
            result[field] = deserialize_json_field(value)

    
    # ─── Calculate Last Modified By (from workflow_steps) ───
    last_modified_by = "-"
    if invoice.workflow_steps:
        # Sort by timestamp desc to find the most recent non-pending action
        sorted_steps = sorted(invoice.workflow_steps, key=lambda x: x.timestamp, reverse=True)
        for step in sorted_steps:
            if step.status in ["completed", "approved", "rejected", "reworked"]:
                # If it's a multi-step workflow, we want the most recent 'human' action
                # But 'Processed' (by scanner) is also a valid 'modified by'
                last_modified_by = step.user
                break
                
    # If no one has acted yet, fallback to uploader
    if last_modified_by == "-":
        last_modified_by = invoice.uploaded_by
        
    # 3. Format the display name (resolve email to username if possible)
    if last_modified_by and "@" in last_modified_by:
        # Use user_map if provided for efficiency
        if user_map and last_modified_by.lower() in user_map:
             last_modified_by = user_map[last_modified_by.lower()]
        elif minimal:
             last_modified_by = last_modified_by.split("@")[0]
        else:
            db = object_session(invoice)
            if db:
                user_obj = db.query(User).filter(User.email == last_modified_by).first()
                if user_obj:
                    last_modified_by = user_obj.username or user_obj.full_name or last_modified_by.split("@")[0]
                else:
                    last_modified_by = last_modified_by.split("@")[0]
            else:
                last_modified_by = last_modified_by.split("@")[0]
            
    result["last_modified_by"] = last_modified_by
    result["approver"] = last_modified_by 

    # ─── Calculate Workflow Users (Stage Role Names) ───
    roles = ["HOA User", "HOA Approver", "AP User", "AP Approver"]
    if invoice.assigned_approvers_list:
        for a in invoice.assigned_approvers_list:
            if getattr(a, "is_finance", False) and "Finance Team" not in roles:
                roles.append("Finance Team")

    result["workflow_users"] = ", ".join(roles) 
    
    if include_relationships and not minimal:
        # Status history (Heavy relationship, skip in minimal/list mode)
        if invoice.status_history:
            result["status_history"] = [
                {
                    "status": h.status,
                    "user": user_map.get(h.user.lower()) if user_map and h.user and "@" in h.user else h.user,
                    "timestamp": h.timestamp,
                    "comment": h.comment,
                    "approver_level": h.approver_level
                }
                for h in sorted(invoice.status_history, key=lambda x: x.timestamp)
            ]
        else:
            result["status_history"] = []
        
        # Approved by
        if invoice.approved_by_list:
            result["approved_by"] = [a.approver_email for a in invoice.approved_by_list]
        else:
            result["approved_by"] = []
    elif include_relationships and minimal:
        # In minimal mode, we still provide empty lists for compatibility
        result["status_history"] = []
        result["approved_by"] = []
        
    # Assigned approvers (Grouped by sequence_order/level)
    # This is needed in both minimal and full mode for "Next Approver" display
    if include_relationships:
        if invoice.assigned_approvers_list:
            # Sort by sequence_order first
            sorted_approvers = sorted(invoice.assigned_approvers_list, key=lambda x: x.sequence_order)
            grouped = {}        # { seq_order: {"emails": [...], "names": [...], "is_finance": bool} }
            for a in sorted_approvers:
                seq = a.sequence_order
                if seq not in grouped:
                    grouped[seq] = {"emails": [], "names": [], "is_finance": bool(a.is_finance)}
                
                email = a.approver_email
                grouped[seq]["emails"].append(email)
                
                # Resolve name
                name = email
                if user_map and email.lower() in user_map:
                    name = user_map[email.lower()]
                elif email and "@" in email:
                    name = email.split("@")[0]
                grouped[seq]["names"].append(name)
            
            # Return as a list of level dicts ordered by sequence_order
            # Each dict: { "emails": [...], "names": [...], "is_finance": bool }
            result["assigned_approvers"] = [grouped[seq] for seq in sorted(grouped.keys())]
        else:
            result["assigned_approvers"] = []
    
    return result


from common.utils.date_utils import get_ist_now

def dict_to_invoice(data: Dict[str, Any], db: Session) -> Invoice:
    """
    Convert dictionary to SQLAlchemy Invoice model.
    Handles nested relationships properly.
    """
    # Extract relationship data
    status_history_data = data.pop("status_history", [])
    approved_by_data = data.pop("approved_by", [])
    assigned_approvers_data = data.pop("assigned_approvers", [])
    
    # Remove MongoDB-specific fields
    data.pop("_id", None)
    data.pop("id", None)
    
    # Serialize JSON fields
    json_fields = [
        "extracted_data", "vendor_details", "processing_steps",
        "validation_results", "duplicate_info", "original_items",
        "approver_breakdown", "gl_summary"
    ]
    for field in json_fields:
        if field in data:
            data[field] = serialize_json_field(data[field])
    
    # Get or create user reference
    if "uploaded_by" in data:
        user_list = user_repo.get_multi(db, filters={"username": data["uploaded_by"]}, limit=1)
        user = user_list[0] if user_list else None
        if user:
            data["uploaded_by_id"] = user.id
    
    # Create invoice
    invoice = Invoice(**data)
    
    # Add status history
    for hist in status_history_data:
        history_entry = InvoiceStatusHistory(
            status=hist.get("status"),
            user=hist.get("user"),
            timestamp=hist.get("timestamp", get_ist_now()),
            comment=hist.get("comment"),
            approver_level=hist.get("approver_level")
        )
        invoice.status_history.append(history_entry)
    
    # Add approved by
    for email in approved_by_data:
        approved_entry = InvoiceApprovedBy(approver_email=email)
        invoice.approved_by_list.append(approved_entry)
    
    # Add assigned approvers (Handle flat or nested layout)
    for idx, item in enumerate(assigned_approvers_data):
        # item could be a string (email) OR a list of strings (parallel level)
        emails = [item] if isinstance(item, (str, bytes)) else item
        if not hasattr(emails, '__iter__'): emails = [emails]
        
        for email in emails:
            if email:
                assigned_entry = InvoiceAssignedApprover(
                    approver_email=str(email).strip(),
                    sequence_order=idx + 1 # sequence_order starts at 1
                )
                invoice.assigned_approvers_list.append(assigned_entry)
    
    return invoice


def get_user_by_email(db: Session, email: str) -> Optional[User]:
    """Get user by email"""
    user_list = user_repo.get_multi(db, filters={"email": email}, limit=1)
    return user_list[0] if user_list else None


def get_user_by_username(db: Session, username: str) -> Optional[User]:
    """Get user by username"""
    user_list = user_repo.get_multi(db, filters={"username": username}, limit=1)
    return user_list[0] if user_list else None
