
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";
import { useRouter } from "next/navigation";

import "./contacts.css";

import contactService, {
    ContactResponseDto,
} from "../apiservice/contactservice";

import categoryService, {
    CategoryResponseDto,
} from "../apiservice/categoryservice";

import EditContact from "./edit/page";
import { apiError } from "../utils/apiError";
import tourConnectService from "../apiservice/tourconnectservice";
import TourList, { Tour } from "../component/tourlist";
import TourLogin from "../component/tourloginmodal";
import FormSubmissionList from "../component/FormSubmissionList";

type ExcelContact = {
    name?: string | null;
    phone: string;
    email?: string | null;
    companyDetails?: string | null;
    role?: string | null;
    categoryIds: number[];
};

function Contact() {
    const router = useRouter();

    const fileInputRef = useRef<HTMLInputElement>(null);
    const initialCheckRef = useRef(false);

    const [checkingTms, setCheckingTms] = useState(true);
    const [disconnectingTms, setDisconnectingTms] = useState(false);
    const [tmsConnected, setTmsConnected] = useState(false);
    const [tmsError, setTmsError] = useState("");

    const [contacts, setContacts] = useState<ContactResponseDto[]>([]);
    const [categories, setCategories] = useState<CategoryResponseDto[]>([]);

    const [categoryNameMap, setCategoryNameMap] = useState<
        Record<number, string>
    >({});

    const [showTourList, setShowTourList] = useState(false);
    const [selectedTour, setSelectedTour] = useState<Tour | null>(null);
    const [showTmsLogin, setShowTmsLogin] = useState(false);
    const [showFormSubmissions, setShowFormSubmissions] = useState(false);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [bulkUploading, setBulkUploading] = useState(false);


    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(20);

    const [editingContactId, setEditingContactId] = useState<number | null>(
        null
    );

    const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
        null
    );

    const getCompanyId = (): number | null => {
        const storedCompanyId = sessionStorage.getItem("companyId");

        if (!storedCompanyId) {
            return null;
        }

        const id = Number(storedCompanyId);

        return Number.isSafeInteger(id) && id > 0 ? id : null;
    };

    const showToast = (
        icon: "success" | "error" | "warning",
        title: string
    ) => {
        Swal.fire({
            toast: true,
            position: "top-end",
            icon,
            title,
            showConfirmButton: false,
            timer: 3000,
            timerProgressBar: true,
        });
    };

    const escapeHtml = (value: string) => {
        return value.replace(/[&<>"']/g, (character) => {
            const entities: Record<string, string> = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;",
            };

            return entities[character];
        });
    };

    const fetchContacts = useCallback(async () => {
        try {
            setLoading(true);
            setError("");

            const companyId = getCompanyId();

            if (!companyId) {
                setError("Company ID not found. Please login again.");

                setContacts([]);
                setCategories([]);
                setCategoryNameMap({});

                return;
            }

            const [contactResponse, categoryResponse] = await Promise.all([
                contactService.getContactsByCompanyId({
                    companyId,
                }),

                categoryService.getCategoriesByCompanyId({
                    companyId,
                }),
            ]);

            const contactData = contactResponse || [];
            const categoryData = categoryResponse || [];

            setContacts(contactData);
            setCategories(categoryData);

            const nameMap: Record<number, string> = {};

            categoryData.forEach((category) => {
                nameMap[Number(category.id)] = category.categoryName;
            });

            setCategoryNameMap(nameMap);

            setSelectedCategoryId((previous) => {
                if (
                    previous !== null &&
                    !categoryData.some(
                        (category) => Number(category.id) === previous
                    )
                ) {
                    return null;
                }

                return previous;
            });

            setCurrentPage(1);
        } catch (err) {
            console.error("Contact/category fetch error:", err);
            setError(apiError(err));
        } finally {
            setLoading(false);
        }
    }, []);

    const checkTmsConnection = useCallback(async (): Promise<boolean> => {
        const companyId = getCompanyId();

        if (!companyId) {
            setTmsConnected(false);
            setCheckingTms(false);
            return false;
        }

        setCheckingTms(true);
        setTmsError("");

        try {
            const connected = await tourConnectService.isConnected(companyId);

            setTmsConnected(Boolean(connected));

            return Boolean(connected);
        } catch (err) {
            console.error("TMS connection check failed:", err);

            setTmsConnected(false);
            setTmsError(apiError(err));

            return false;
        } finally {
            setCheckingTms(false);
        }
    }, []);

    useEffect(() => {
        if (initialCheckRef.current) {
            return;
        }

        initialCheckRef.current = true;

        void fetchContacts();
        void checkTmsConnection();
    }, [fetchContacts, checkTmsConnection]);

    const filteredContacts = (
        selectedCategoryId === null
            ? contacts
            : contacts.filter((contact) =>
                contact.categoryIds?.some(
                    (id) => Number(id) === selectedCategoryId
                )
            )
    ).sort((a, b) => {
        return (
            new Date(b.createdAt || 0).getTime() -
            new Date(a.createdAt || 0).getTime()
        );
    });

    const totalPages = Math.ceil(filteredContacts.length / rowsPerPage);

    const startIndex = (currentPage - 1) * rowsPerPage;

    const currentContacts = filteredContacts.slice(
        startIndex,
        startIndex + rowsPerPage
    );

    const openEditPage = (contact: ContactResponseDto) => {
        setEditingContactId(contact.id);
    };

    const handleRowsChange = (
        event: React.ChangeEvent<HTMLSelectElement>
    ) => {
        setRowsPerPage(Number(event.target.value));
        setCurrentPage(1);
    };

    const handleDelete = async (id: number) => {
        const result = await Swal.fire({
            title: "Are you sure?",
            text: "Do you want to delete this contact?",
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#064e45",
            cancelButtonColor: "#6c7d73",
            confirmButtonText: "Yes, Delete",
            cancelButtonText: "Cancel",
            reverseButtons: true,
            customClass: {
                popup: "category-swal-popup",
                confirmButton: "category-swal-confirm",
                cancelButton: "category-swal-cancel",
            },
        });

        if (!result.isConfirmed) {
            return;
        }

        try {
            await contactService.deleteContact({ id });

            setContacts((previous) =>
                previous.filter((contact) => contact.id !== id)
            );

            const remainingCount = filteredContacts.length - 1;
            const newTotalPages = Math.ceil(
                remainingCount / rowsPerPage
            );

            if (currentPage > newTotalPages && newTotalPages > 0) {
                setCurrentPage(newTotalPages);
            } else if (newTotalPages === 0) {
                setCurrentPage(1);
            }

            showToast("success", "Contact deleted successfully!");
        } catch (err) {
            console.error("Delete contact error:", err);
            showToast("error", apiError(err));
        }
    };

    const formatDate = (date: string | null) => {
        if (!date) {
            return "-";
        }

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "-";
        }

        return parsedDate.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    const downloadExcelTemplate = () => {
        const sampleData = [
            {
                name: "John (Manager)",
                phone: "9876543210",
                email: "john@gmail.com",
                companyDetails: "ABC Pvt. Ltd.",
                role: "Sales Manager",
                categoryIds: "1,2",
            },
            {
                name: "Anu [HR]",
                phone: "9876543211",
                email: "anu@gmail.com",
                companyDetails: "XYZ Solutions",
                role: "HR Executive",
                categoryIds: "2,3",
            },
        ];

        const worksheet = XLSX.utils.json_to_sheet(sampleData);
        const workbook = XLSX.utils.book_new();

        XLSX.utils.book_append_sheet(
            workbook,
            worksheet,
            "Contacts"
        );

        XLSX.writeFile(
            workbook,
            "contacts_bulk_upload_template.xlsx"
        );
    };

    const handleBulkUpload = async (
        event: React.ChangeEvent<HTMLInputElement>
    ) => {
        const file = event.target.files?.[0];

        if (!file) {
            return;
        }

        try {
            setBulkUploading(true);

            const companyId = getCompanyId();

            if (!companyId) {
                showToast(
                    "error",
                    "Company ID not found. Please login again."
                );
                return;
            }

            const buffer = await file.arrayBuffer();

            const workbook = XLSX.read(buffer, {
                type: "array",
            });

            const firstSheetName = workbook.SheetNames[0];

            if (!firstSheetName) {
                showToast("error", "Excel sheet is empty.");
                return;
            }

            const worksheet = workbook.Sheets[firstSheetName];

            if (!worksheet) {
                showToast("error", "Excel sheet is empty.");
                return;
            }

            const rows = XLSX.utils.sheet_to_json<
                Record<string, unknown>
            >(worksheet, {
                defval: "",
            });

            if (rows.length === 0) {
                showToast(
                    "error",
                    "No contact records found in Excel."
                );
                return;
            }

            const availableCategoryIds = new Set(
                categories.map((category) => Number(category.id))
            );

            const validContacts: ExcelContact[] = [];
            const errors: string[] = [];

            rows.forEach((rawRow, index) => {
                const rowNumber = index + 2;
                const row = Object.fromEntries(
                    Object.entries(rawRow).map(([key, value]) => [
                        key.replace(/[\s_]/g, "").toLowerCase(),
                        value,
                    ])
                );

                const name = String(
                    row.name || row.contactname || row.fullname || ""
                ).trim();
                const phone = String(row.phone || "").trim();
                const email = String(row.email || "").trim();
                const companyDetails = String(row.companydetails ?? "").trim();
                const role = String(row.role ?? "").trim();
                const rawCategoryIds = String(row.categoryids || "").trim();

                if (!name) {
                    errors.push(
                        `Row ${rowNumber}: Name is missing. Columns found: ${Object.keys(rawRow).join(", ")}`
                    );
                    return;
                }

                const categoryIds = rawCategoryIds
                    .split(",")
                    .map((id) => Number(id.trim()))
                    .filter(
                        (id) => Number.isInteger(id) && id > 0
                    );

                if (!phone) {
                    errors.push(
                        `Row ${rowNumber}: Phone number is required.`
                    );
                    return;
                }

                if (
                    email &&
                    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
                ) {
                    errors.push(
                        `Row ${rowNumber}: Invalid email address.`
                    );
                    return;
                }

                if (!/^\+?[0-9]{7,15}$/.test(phone)) {
                    errors.push(
                        `Row ${rowNumber}: Invalid phone number.`
                    );
                    return;
                }

                if (
                    !rawCategoryIds ||
                    categoryIds.length === 0 ||
                    rawCategoryIds.split(",").some(
                        (id) =>
                            !/^\d+$/.test(id.trim()) ||
                            Number(id.trim()) <= 0
                    )
                ) {
                    errors.push(
                        `Row ${rowNumber}: Please provide at least one valid category ID.`
                    );
                    return;
                }

                if (
                    new Set(categoryIds).size !== categoryIds.length
                ) {
                    errors.push(
                        `Row ${rowNumber}: Duplicate category IDs found.`
                    );
                    return;
                }

                const invalidCategoryIds = categoryIds.filter(
                    (id) => !availableCategoryIds.has(id)
                );

                if (invalidCategoryIds.length > 0) {
                    errors.push(
                        `Row ${rowNumber}: Invalid company category IDs: ${invalidCategoryIds.join(", ")}.`
                    );
                    return;
                }

                validContacts.push({
                    name: name || null,
                    phone,
                    email: email || null,
                    companyDetails: companyDetails || null,
                    role: role || null,
                    categoryIds,
                });
            });

            if (validContacts.length === 0) {
                await Swal.fire({
                    icon: "error",
                    title: "No valid contacts",
                    html: `
                        <div style="max-height:250px;overflow-y:auto;text-align:left">
                            ${errors
                            .slice(0, 15)
                            .map(
                                (item) =>
                                    `<div>${escapeHtml(item)}</div>`
                            )
                            .join("")}
                        </div>
                    `,
                    confirmButtonColor: "#064e45",
                });

                return;
            }

            const confirmation = await Swal.fire({
                title: "Confirm Bulk Upload",
                html: `
                    <div style="text-align:left">
                        <p><strong>Total Excel rows:</strong> ${rows.length}</p>
                        <p><strong>Valid contacts:</strong> ${validContacts.length}</p>
                        <p><strong>Invalid rows:</strong> ${errors.length}</p>
                    </div>
                `,
                icon: "question",
                showCancelButton: true,
                confirmButtonText: "Upload Contacts",
                cancelButtonText: "Cancel",
                confirmButtonColor: "#064e45",
            });

            if (!confirmation.isConfirmed) {
                return;
            }

            let successCount = 0;

            const uploadErrors = [...errors];

            for (const contact of validContacts) {
                try {
                    await contactService.createContact({
                        name: contact.name || "",
                        phone: contact.phone,
                        email: contact.email || "",
                        companyDetails: contact.companyDetails || "",
                        role: contact.role || "",
                        categoryIds: contact.categoryIds,
                        companyId,
                    });

                    successCount++;
                } catch (err) {
                    console.error(
                        `Failed to upload contact ${contact.phone}:`,
                        err
                    );

                    uploadErrors.push(
                        `${contact.phone}: ${apiError(err)}`
                    );
                }
            }

            await fetchContacts();

            await Swal.fire({
                icon: successCount > 0 ? "success" : "error",
                title: "Bulk Upload Completed",
                html: `
        <div class="bulk-upload-result">

            <div class="bulk-upload-stats">

                <div class="upload-stat success">
                    <div class="stat-label">
                        Successfully Uploaded
                    </div>
                    <div class="stat-count">
                        ${successCount}
                    </div>
                </div>

                <div class="upload-stat failed">
                    <div class="stat-label">
                        Failed
                    </div>
                    <div class="stat-count">
                        ${uploadErrors.length}
                    </div>
                </div>

            </div>

            ${uploadErrors.length
                        ? `
                        <div class="upload-validation">

                            <div class="validation-heading">
                                Validation Issues
                            </div>

                            <div class="validation-list">
                                ${uploadErrors
                            .slice(0, 15)
                            .map(
                                (item) =>
                                    `<div class="validation-item">
                                                ${escapeHtml(item)}
                                            </div>`
                            )
                            .join("")}
                            </div>

                            ${uploadErrors.length > 15
                            ? `<div class="more-issues">
                                        + ${uploadErrors.length - 15} more issues
                                       </div>`
                            : ""
                        }

                        </div>
                    `
                        : ""
                    }

        </div>
    `,
                confirmButtonText: "OK",
                confirmButtonColor: "#064e45",
                customClass: {
                    popup: "bulk-upload-swal",
                    title: "bulk-upload-title",
                    htmlContainer: "bulk-upload-html"
                },
                buttonsStyling: true,
                allowOutsideClick: false
            });
        } catch (err) {
            console.error("Bulk upload error:", err);
            showToast("error", apiError(err));
        } finally {
            setBulkUploading(false);

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const handleTmsClick = () => {
        if (checkingTms || disconnectingTms) {
            return;
        }

        if (tmsConnected) {
            setShowTourList(true);
        } else {
            setShowTmsLogin(true);
        }
    };

    const handleTmsDisconnect = async () => {
        const companyId = getCompanyId();

        if (!companyId) {
            setTmsError(
                "Company ID not found. Please login again."
            );
            return;
        }

        const confirmation = await Swal.fire({
            title: "Disconnect TMS?",
            text: "This will remove the TMS connection for this WhatsApp company.",
            icon: "warning",
            showCancelButton: true,
            confirmButtonText: "Yes, disconnect",
            cancelButtonText: "Cancel",
            confirmButtonColor: "#dc2626",
        });

        if (!confirmation.isConfirmed) {
            return;
        }

        setDisconnectingTms(true);
        setTmsError("");

        try {
            await tourConnectService.disconnect(companyId);

            setTmsConnected(false);
            setShowTourList(false);
            setShowFormSubmissions(false);
            setShowTmsLogin(false);
            setSelectedTour(null);

            sessionStorage.removeItem("tms_connected");
            sessionStorage.removeItem("tms_access_token");
            sessionStorage.removeItem("tms_login_response");

            await Swal.fire({
                title: "Disconnected",
                text: "TMS has been disconnected successfully.",
                icon: "success",
                confirmButtonColor: "#064e45",
            });
        } catch (err) {
            console.error("TMS disconnect error:", err);
            setTmsError(apiError(err));
        } finally {
            setDisconnectingTms(false);
        }
    };

    return (
        <>
            <section className="category-page">

                <div className="category-header">
                    <div className="manage-organize">
                        <div className="contact-header">
                            <h2>Contacts</h2>
                            <p>Manage and organize your contacts</p>
                        </div>

                        <div className="contact-tms-actions">
                            <button
                                type="button"
                                className="cmp-btn cmp-tms-btn"
                                onClick={handleTmsClick}
                                disabled={
                                    checkingTms || disconnectingTms
                                }
                            >
                                <i className="bi bi-link-45deg"></i>

                                {checkingTms
                                    ? "Checking..."
                                    : tmsConnected
                                        ? "Select Tours"
                                        : "Connect TMS"}
                            </button>

                            {tmsConnected && (
                                <button
                                    type="button"
                                    className="cmp-btn"
                                    onClick={handleTmsDisconnect}
                                    disabled={disconnectingTms}
                                    style={{
                                        background: "#dc2626",
                                        color: "#fff",
                                        borderColor: "#dc2626",
                                    }}
                                >
                                    <i className="bi bi-unlink"></i>

                                    {disconnectingTms
                                        ? "Disconnecting..."
                                        : "Disconnect TMS"}
                                </button>
                            )}
                        </div>

                        {tmsError && (
                            <p
                                className="cmp-err"
                                style={{ marginTop: "10px" }}
                            >
                                {tmsError}
                            </p>
                        )}
                    </div>

                </div>

                <div className="contact-category-filter-section">
                    <div className="contact-category-filter-heading">
                        <div>
                            <h3>Filter by Category</h3>
                            <p>Select a category to view its contacts</p>
                        </div>
                    </div>

                    <div className="contact-category-filter-list">
                        <button
                            type="button"
                            className={`contact-filter-item ${selectedCategoryId === null
                                ? "active"
                                : ""
                                }`}
                            onClick={() => {
                                setSelectedCategoryId(null);
                                setCurrentPage(1);
                            }}
                        >
                            <span className="contact-filter-name">
                                <i className="bi bi-people"></i>
                                All Contacts
                            </span>

                            <span className="contact-filter-count">
                                {contacts.length}
                            </span>
                        </button>

                        {categories.map((category) => {
                            const count = contacts.filter((contact) =>
                                contact.categoryIds?.some(
                                    (id) =>
                                        Number(id) === Number(category.id)
                                )
                            ).length;

                            return (
                                <button
                                    type="button"
                                    key={category.id}
                                    className={`contact-filter-item ${selectedCategoryId ===
                                        Number(category.id)
                                        ? "active"
                                        : ""
                                        }`}
                                    onClick={() => {
                                        setSelectedCategoryId(
                                            Number(category.id)
                                        );
                                        setCurrentPage(1);
                                    }}
                                >
                                    <span className="contact-filter-name">
                                        <i className="bi bi-tag"></i>
                                        {category.categoryName}
                                    </span>

                                    <span className="contact-filter-count">
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>


                <div className="category-table-card">


                    <div className="category-table-heading">
                        <div>
                            <h3>Contact List</h3>

                            <p>
                                {selectedCategoryId === null
                                    ? "View and manage all your contacts"
                                    : `Showing contacts in ${categories.find(
                                        (category) =>
                                            Number(category.id) ===
                                            selectedCategoryId
                                    )?.categoryName ||
                                    "selected category"
                                    }`}
                            </p>
                        </div>


                        <div className="contact-header-buttons">


                            <button
                                type="button"
                                className="category-add-btn"
                                onClick={() =>
                                    router.push("/contacts/add")
                                }
                            >
                                <i className="bi bi-plus-lg"></i>
                                Add Contact
                            </button>


                            <button
                                type="button"
                                className="contact-excel-template-btn"
                                onClick={downloadExcelTemplate}
                            >
                                <i className="bi bi-download"></i>
                                Excel Template
                            </button>


                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".xlsx,.xls"
                                hidden
                                onChange={handleBulkUpload}
                            />

                            <button
                                type="button"
                                className="contact-bulk-upload-btn"
                                onClick={() =>
                                    fileInputRef.current?.click()
                                }
                                disabled={
                                    bulkUploading ||
                                    loading ||
                                    categories.length === 0
                                }
                            >
                                {bulkUploading ? (
                                    <>
                                        <span className="spinner-border spinner-border-sm me-2"></span>
                                        Uploading...
                                    </>
                                ) : (
                                    <>
                                        <i className="bi bi-file-earmark-spreadsheet"></i>
                                        Bulk Upload
                                    </>
                                )}
                            </button>


                            <button
                                type="button"
                                className="category-refresh-btn"
                                onClick={() => void fetchContacts()}
                                disabled={loading}
                            >
                                <i className="bi bi-arrow-clockwise"></i>
                                Refresh
                            </button>

                        </div>
                    </div>


                    <div className="category-table-wrapper">
                        <table className="category-table">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Contact Name</th>
                                    <th>Phone</th>
                                    <th>Email</th>
                                    <th>Categories</th>
                                    <th>Created Date</th>
                                    <th>Updated Date</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="category-message"
                                        >
                                            Loading contacts...
                                        </td>
                                    </tr>
                                ) : error ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="category-message category-error"
                                        >
                                            {error}
                                        </td>
                                    </tr>
                                ) : currentContacts.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="category-message"
                                        >
                                            No contacts found.
                                        </td>
                                    </tr>
                                ) : (
                                    currentContacts.map(
                                        (contact, index) => (
                                            <tr key={contact.id}>
                                                <td className="category-id">
                                                    {startIndex + index + 1}
                                                </td>

                                                <td>
                                                    <div className="category-name-cell">
                                                        <div className="category-icon">
                                                            <i className="bi bi-person"></i>
                                                        </div>

                                                        <span>
                                                            {contact.name || "-"}
                                                        </span>
                                                    </div>
                                                </td>

                                                <td>
                                                    {contact.phone || "-"}
                                                </td>

                                                <td>
                                                    {contact.email || "-"}
                                                </td>

                                                <td>
                                                    <div className="contact-category-list">
                                                        {contact.categoryIds?.length ? (
                                                            contact.categoryIds.map(
                                                                (categoryId) => (
                                                                    <span
                                                                        className="contact-category-label"
                                                                        key={`${contact.id}-${categoryId}`}
                                                                    >
                                                                        {categoryNameMap[
                                                                            Number(
                                                                                categoryId
                                                                            )
                                                                        ] ||
                                                                            `Category ${categoryId}`}
                                                                    </span>
                                                                )
                                                            )
                                                        ) : (
                                                            "-"
                                                        )}
                                                    </div>
                                                </td>

                                                <td>
                                                    {formatDate(
                                                        contact.createdAt
                                                    )}
                                                </td>

                                                <td>
                                                    {formatDate(
                                                        contact.updatedAt
                                                    )}
                                                </td>

                                                <td>
                                                    <div className="category-actions">
                                                        <button
                                                            type="button"
                                                            title="Edit contact"
                                                            className="category-edit-btn"
                                                            onClick={() =>
                                                                openEditPage(
                                                                    contact
                                                                )
                                                            }
                                                        >
                                                            <i className="bi bi-pencil-square"></i>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            title="Delete contact"
                                                            className="category-delete-btn"
                                                            onClick={() =>
                                                                handleDelete(
                                                                    contact.id
                                                                )
                                                            }
                                                        >
                                                            <i className="bi bi-trash3"></i>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    )
                                )}
                            </tbody>
                        </table>
                    </div>


                    {!loading && !error && (
                        <div className="category-pagination">
                            <div className="category-pagination-left">
                                <span>Rows per page</span>

                                <select
                                    value={rowsPerPage}
                                    onChange={handleRowsChange}
                                    className="category-pagination-select"
                                >
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                    <option value={200}>200</option>
                                </select>

                                <span className="category-pagination-info">
                                    {filteredContacts.length === 0
                                        ? "0 of 0"
                                        : `${startIndex + 1}-${Math.min(
                                            startIndex + rowsPerPage,
                                            filteredContacts.length
                                        )} of ${filteredContacts.length}`}
                                </span>
                            </div>

                            <div className="category-pagination-right">
                                <button
                                    type="button"
                                    className="category-page-arrow"
                                    disabled={
                                        currentPage === 1 ||
                                        totalPages === 0
                                    }
                                    onClick={() =>
                                        setCurrentPage((page) => page - 1)
                                    }
                                >
                                    <i className="bi bi-chevron-left"></i>
                                </button>

                                {Array.from(
                                    { length: totalPages },
                                    (_, index) => index + 1
                                ).map((page) => (
                                    <button
                                        key={page}
                                        type="button"
                                        className={`category-page-number ${currentPage === page
                                            ? "active"
                                            : ""
                                            }`}
                                        onClick={() =>
                                            setCurrentPage(page)
                                        }
                                    >
                                        {page}
                                    </button>
                                ))}

                                <button
                                    type="button"
                                    className="category-page-arrow"
                                    disabled={
                                        currentPage === totalPages ||
                                        totalPages === 0
                                    }
                                    onClick={() =>
                                        setCurrentPage((page) => page + 1)
                                    }
                                >
                                    <i className="bi bi-chevron-right"></i>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </section>


            {editingContactId !== null && (
                <EditContact
                    contactId={editingContactId}
                    onClose={() => setEditingContactId(null)}
                    onUpdated={fetchContacts}
                />
            )}

            {showTmsLogin && (
                <TourLogin
                    onClose={async () => {
                        setShowTmsLogin(false);

                        const connected = await checkTmsConnection();

                        if (connected) {
                            setShowTourList(true);
                        }
                    }}
                />
            )}

            {showTourList && (
                <TourList
                    onClose={() => setShowTourList(false)}
                    onSelect={(tour) => {
                        setSelectedTour(tour);
                        setShowTourList(false);
                        setShowFormSubmissions(true);
                    }}
                />
            )}

            {showFormSubmissions && selectedTour && (
                <FormSubmissionList
                    tourCode={selectedTour.tourCode}
                    onClose={() => setShowFormSubmissions(false)}
                />
            )}
        </>
    );
}

export default Contact;
