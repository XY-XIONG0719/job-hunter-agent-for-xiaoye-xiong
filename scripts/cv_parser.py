#!/usr/bin/env python3
"""
Standalone Python CV Parser for PDF, Word (.docx / .doc), and TXT files.
Usage:
  python3 scripts/cv_parser.py path/to/cv.pdf
  python3 scripts/cv_parser.py path/to/cv.docx --json
"""

import argparse
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
import zlib

MARKETING_SKILLS = [
    "Digital Marketing",
    "Marketing Manager",
    "Brand Management",
    "Brand Strategy",
    "E-commerce",
    "Shopify",
    "PrestaShop",
    "WooCommerce",
    "Amazon",
    "Google Ads",
    "Meta Ads",
    "TikTok Ads",
    "LinkedIn Ads",
    "SEO",
    "SEA",
    "SEM",
    "Google Analytics",
    "GA4",
    "Looker Studio",
    "HubSpot",
    "Klaviyo",
    "CRM",
    "Acquisition Strategy",
    "Growth Marketing",
    "Content Marketing",
    "Social Media",
    "Influencer Marketing",
    "KOL",
    "A/B Testing",
    "CRO",
]


def clean_text(raw: str) -> str:
    raw = raw.replace("\r\n", "\n").replace("\x00", "")
    raw = re.sub(r"[ \t]+\n", "\n", raw)
    raw = re.sub(r"\n{3,}", "\n\n", raw)
    return raw.strip()


def extract_docx(path: str) -> str:
    try:
        import docx  # type: ignore

        doc = docx.Document(path)
        return clean_text("\n".join(p.text for p in doc.paragraphs if p.text.strip()))
    except ImportError:
        pass

    # Pure-stdlib .docx XML extraction (zero external dependencies)
    with zipfile.ZipFile(path, "r") as zf:
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    paragraphs = []
    for p in root.iter():
        if p.tag.endswith("}p"):
            texts = [t.text for t in p.iter() if t.tag.endswith("}t") and t.text]
            if texts:
                paragraphs.append("".join(texts))
    return clean_text("\n".join(paragraphs))


def extract_pdf(path: str) -> str:
    try:
        from pypdf import PdfReader  # type: ignore

        reader = PdfReader(path)
        return clean_text("\n".join(page.extract_text() or "" for page in reader.pages))
    except ImportError:
        pass

    # Pure-stdlib PDF stream text fallback for uncompressed/FlateDecode text PDFs
    with open(path, "rb") as f:
        data = f.read()

    chunks = []
    # 1. Direct literal strings outside compressed streams
    for m in re.findall(rb"\(([^()]{2,200})\)\s*Tj", data):
        try:
            chunks.append(m.decode("utf-8", errors="ignore"))
        except Exception:
            pass

    # 2. FlateDecode streams
    for stream in re.findall(rb"stream[\r\n]+(.*?)[\r\n]+endstream", data, re.S):
        try:
            decompressed = zlib.decompress(stream)
            for m in re.findall(rb"\(([^()]{1,200})\)\s*Tj", decompressed):
                chunks.append(m.decode("latin1", errors="ignore"))
            for arr in re.findall(rb"\[(.*?)\]\s*TJ", decompressed, re.S):
                parts = re.findall(rb"\(([^()]*)\)", arr)
                if parts:
                    chunks.append(b"".join(parts).decode("latin1", errors="ignore"))
        except Exception:
            continue

    extracted = clean_text(" ".join(chunks))
    if len(extracted) < 15:
        raise RuntimeError(
            "PDF requires 'pypdf' (pip install pypdf) or Node.js 'pdf-parse' in the web app."
        )
    return extracted


def extract_legacy_doc(path: str) -> str:
    with open(path, "rb") as f:
        raw = f.read().decode("latin1", errors="ignore")
    lines = re.findall(r"[A-Za-z0-9À-ÿ ,.;:/@+\-()]{6,}", raw)
    return clean_text("\n".join(lines))


def parse_cv(path: str) -> dict:
    if not os.path.isfile(path):
        raise FileNotFoundError(f"File not found: {path}")

    ext = os.path.splitext(path)[1].lower().lstrip(".")
    if ext == "pdf":
        text = extract_pdf(path)
    elif ext == "docx":
        text = extract_docx(path)
    elif ext == "doc":
        try:
            text = extract_docx(path)
        except Exception:
            text = extract_legacy_doc(path)
    elif ext in ("txt", "md"):
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            text = clean_text(f.read())
    else:
        raise ValueError(f"Unsupported format '.{ext}'. Use .pdf, .docx, .doc, or .txt")

    email_match = re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", text)
    phone_match = re.search(r"(\+?\d[\d\s().-]{7,}\d)", text)
    lower = text.lower()
    skills = [s for s in MARKETING_SKILLS if s.lower() in lower]

    return {
        "file_name": os.path.basename(path),
        "file_type": ext,
        "word_count": len(text.split()),
        "char_count": len(text),
        "detected_email": email_match.group(0) if email_match else None,
        "detected_phone": phone_match.group(0).strip() if phone_match else None,
        "detected_skills": skills,
        "text": text,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Extract structured CV text and skills from PDF or Word files."
    )
    parser.add_argument("file", help="Path to CV (.pdf, .docx, .doc, .txt)")
    parser.add_argument("--json", action="store_true", help="Output JSON")
    args = parser.parse_args()

    try:
        result = parse_cv(args.file)
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        print(f"=== {result['file_name']} ({result['file_type'].upper()}) ===")
        print(f"Words: {result['word_count']} | Chars: {result['char_count']}")
        print(f"Skills: {', '.join(result['detected_skills']) or 'None detected'}")
        print("\n--- Extracted Text ---")
        print(result["text"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
