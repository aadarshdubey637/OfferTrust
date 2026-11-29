"""Creates sample offer-letter PDFs in backend/var/demo_pdfs to demo the forensics and sender-identity checks.

python scripts/make_demo_pdfs.py
"""

from pathlib import Path

import pymupdf

OUT = Path(__file__).resolve().parents[1] / "var" / "demo_pdfs"
OUT.mkdir(parents=True, exist_ok=True)


def letter(name: str, company: str, ref: str, title: str, hr_email: str) -> bytes:
    text = (
        f"{company}\nOFFER OF EMPLOYMENT\nRef No: {ref}\nDate: 15 March 2026\n\nDear {name},\n\n"
        f"We are pleased to offer you the position of {title} at {company}.\nLocation: Bengaluru, India\n"
        "Date of Joining: 01 May 2026\nOffer valid until: 30 March 2099\n\nAnnual CTC: INR 1,800,000\n"
        f"Fixed Pay: INR 1,500,000\nVariable Pay: INR 300,000\nHR Contact: Rahul Mehta, {hr_email}\n"
        "Authorized Signatory: Anita Rao\n"
    )
    d = pymupdf.open()
    d.new_page().insert_text((50, 60), text, fontsize=10)
    out = d.tobytes()
    d.close()
    return out


# 1) clean letter from the verified demo organization (domain matches acme.demo)
(OUT / "1_clean_acme.pdf").write_bytes(
    letter("Demo Candidate", "Acme Technologies Pvt Ltd", "ACME/HR/2026/0101", "Backend Engineer", "rahul@acme.demo")
)

# 2) free-mail HR contact -> Sender identity warning
(OUT / "2_freemail_contact.pdf").write_bytes(
    letter(
        "Demo Candidate",
        "Acme Technologies Pvt Ltd",
        "ACME/HR/2026/0102",
        "Backend Engineer",
        "acme.recruiter@gmail.com",
    )
)

# 3) contact domain does not match the organization's domain -> Sender identity warning
(OUT / "3_domain_mismatch.pdf").write_bytes(
    letter(
        "Demo Candidate", "Acme Technologies Pvt Ltd", "ACME/HR/2026/0103", "Backend Engineer", "hr@acme-careers.net"
    )
)

# 4) tampered: edited with an online tool, hidden white text and a figure in a different font -> Document forensics warning
tmp = OUT / "4_tampered_tmp.pdf"
tmp.write_bytes(
    letter("Demo Candidate", "Acme Technologies Pvt Ltd", "ACME/HR/2026/0104", "Backend Engineer", "rahul@acme.demo")
)
d = pymupdf.open(str(tmp))
d.set_metadata({"producer": "iLovePDF", "creator": "iLovePDF"})
d[0].insert_text((50, 700), "Guaranteed joining bonus 500,000", fontsize=10, color=(1, 1, 1))
d[0].insert_text((330, 160), "INR 9,900,000", fontsize=10, fontname="cour")
d.saveIncr()
d.close()
tmp.replace(OUT / "4_tampered_edited.pdf")

print("Created in", OUT)
for f in sorted(OUT.glob("*.pdf")):
    print(" -", f.name)
