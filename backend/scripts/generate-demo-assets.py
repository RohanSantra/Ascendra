#!/usr/bin/env python3
"""Generate deterministic, clearly synthetic assets used by Ascendra seeders.

The repository keeps generated files so ordinary seed runs do not need Python.
Re-run this utility only when intentionally refreshing the demo asset library.
Requires Pillow for profile illustrations and screenshots.
"""

from pathlib import Path
from textwrap import wrap
from zipfile import ZIP_DEFLATED, ZipFile
import html
import io

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parent / "assets"

SUPPLEMENTARY_GUIDES = [
    ("Business Communication Foundations", "Communicate decisions clearly", "Draft a concise status update", "Confirm purpose, audience and action"),
    ("Customer Service Excellence", "Resolve requests professionally", "Practice a service recovery conversation", "Listen, acknowledge and agree next steps"),
    ("Project Planning Essentials", "Translate goals into a workable plan", "Create a milestone plan", "Define scope, owners and dependencies"),
    ("Risk Identification and Controls", "Identify and prioritize delivery risks", "Create a risk register", "Record likelihood, impact and mitigation"),
    ("Meeting Facilitation", "Run focused, inclusive meetings", "Facilitate a decision meeting", "Publish decisions and owners"),
    ("Change Management Basics", "Support a practical change process", "Plan stakeholder communication", "Describe the change and its effect"),
    ("Data Literacy for Teams", "Interpret common operational metrics", "Explain a dashboard trend", "Use context before drawing conclusions"),
    ("Spreadsheet Analysis Skills", "Build reliable spreadsheet summaries", "Create a controlled formula table", "Validate source ranges and outputs"),
    ("Presentation Design", "Create clear visual presentations", "Build a five-slide explanation", "Use one message per slide"),
    ("Time and Priority Management", "Plan work around constraints", "Reorder a weekly task list", "Separate urgent, important and deferred work"),
    ("Remote Collaboration", "Coordinate work across locations", "Draft an asynchronous update", "State status, blockers and decisions"),
    ("Inclusive Workplace Practice", "Design participation for diverse teams", "Review a learning activity for barriers", "Provide multiple ways to participate"),
    ("Feedback and Coaching", "Give actionable improvement feedback", "Practice a coaching conversation", "Separate evidence, impact and next action"),
    ("Conflict Resolution", "Address workplace disagreement constructively", "Plan a mediated discussion", "Focus on behavior and shared outcomes"),
    ("Workplace Safety Awareness", "Recognize common workplace hazards", "Complete a hazard walkthrough", "Escalate risks through the correct channel"),
    ("Information Security Fundamentals", "Apply safe information handling", "Review a risky sharing scenario", "Classify, protect and report information"),
    ("Privacy Awareness", "Handle personal data responsibly", "Minimize a data request", "Collect only what is needed"),
    ("Digital Workplace Etiquette", "Communicate clearly in digital channels", "Rewrite an ambiguous message", "Use a clear subject, context and action"),
    ("Professional Writing", "Write concise, useful documents", "Revise a dense paragraph", "Lead with the decision or outcome"),
    ("Research and Source Evaluation", "Evaluate information quality", "Compare two sources", "Check authority, date and evidence"),
    ("Problem Solving with Evidence", "Use evidence to select an action", "Frame a recurring problem", "Test assumptions before implementing"),
    ("Continuous Improvement", "Improve a routine process", "Run a small improvement experiment", "Measure before and after"),
    ("Quality Assurance Basics", "Define and verify quality expectations", "Create a simple acceptance checklist", "Check requirements before release"),
    ("Test Case Design", "Plan effective functional tests", "Create boundary test cases", "Cover expected, invalid and edge states"),
    ("Software Fundamentals", "Explain core application concepts", "Describe a request-response flow", "Trace input, processing and output"),
    ("Web Development Foundations", "Describe modern web application layers", "Sketch a frontend-to-API flow", "Separate presentation, logic and data"),
    ("Cloud Computing Essentials", "Explain common cloud service concepts", "Choose a suitable service model", "Consider scale, ownership and cost"),
    ("Database Fundamentals", "Use core relational concepts", "Model a small training system", "Identify entities, keys and relationships"),
    ("API Design Basics", "Design predictable service interfaces", "Specify a resource contract", "Use clear names, validation and errors"),
    ("Technical Documentation", "Write useful operational guidance", "Create a troubleshooting note", "Include prerequisites, steps and verification"),
    ("Accessibility Fundamentals", "Recognize common digital barriers", "Review a form for accessibility", "Check labels, focus and contrast"),
    ("User Experience Basics", "Connect interfaces to user goals", "Map a simple task journey", "Remove unnecessary steps"),
    ("Product Discovery", "Turn observations into hypotheses", "Write a discovery question set", "Separate facts, assumptions and evidence"),
    ("Agile Delivery Practices", "Support incremental delivery", "Prepare a sprint-ready story", "Define scope, acceptance and dependencies"),
    ("Leadership Communication", "Communicate direction with clarity", "Deliver a change briefing", "Explain why, what and next action"),
    ("Strategic Thinking", "Connect initiatives to outcomes", "Create a simple strategy map", "Trace activity, capability and result"),
    ("Financial Literacy", "Interpret basic financial statements", "Explain a budget variance", "Connect numbers to operational causes"),
    ("Procurement Basics", "Plan a responsible purchase", "Create a supplier evaluation matrix", "Compare fit, cost, risk and support"),
    ("Operations Management", "Improve routine service delivery", "Map a support workflow", "Identify wait points and owners"),
    ("Supply Chain Fundamentals", "Explain the flow of goods and information", "Identify a supply risk", "Trace upstream and downstream impacts"),
    ("Environmental Responsibility", "Recognize practical sustainability actions", "Create a resource-reduction plan", "Measure material use and waste"),
    ("Health and Wellbeing at Work", "Support healthier working patterns", "Design a sustainable workload check", "Include recovery, boundaries and escalation"),
    ("Diversity and Inclusion", "Build fair participation practices", "Review a hiring or learning process", "Identify exclusion points and remedies"),
    ("Career Development Planning", "Create an achievable development plan", "Set a 90-day learning goal", "Include evidence and review dates"),
    ("Reflective Practice", "Convert experience into improvement", "Complete a learning reflection", "Describe action, evidence and next experiment"),
    ("Workshop Evaluation", "Measure the usefulness of a learning activity", "Build a short outcome evaluation", "Separate participant reaction, learning and application"),
]


def pdf_bytes(title, subtitle, sections):
    lines = [title, subtitle, "SYNTHETIC ASCENDRA DEVELOPMENT FIXTURE", ""]
    for heading, body in sections:
        lines.append(heading)
        lines.extend(wrap(body, 88))
        lines.append("")
    lines.extend([
        "All people, organizations, credentials, dates and examples in this file are fictional.",
        "This fixture is for development and interface testing only.",
    ])

    commands = ["BT", "/F1 18 Tf", "48 790 Td"]
    for index, line in enumerate(lines[:31]):
        if index == 1:
            commands.extend(["0 -30 Td", "/F1 11 Tf"])
        elif index:
            commands.append("0 -22 Td")
        safe = line.encode("ascii", "replace").decode("ascii")
        safe = safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        commands.append(f"({safe[:110]}) Tj")
    commands.append("ET")
    stream = "\n".join(commands)
    objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        f"<< /Length {len(stream.encode('ascii'))} >>\nstream\n{stream}\nendstream",
    ]
    content = "%PDF-1.4\n%ASCENDRA-SYNTHETIC\n"
    offsets = [0]
    for number, obj in enumerate(objects, 1):
        offsets.append(len(content.encode("ascii")))
        content += f"{number} 0 obj\n{obj}\nendobj\n"
    xref = len(content.encode("ascii"))
    content += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n"
    content += "".join(f"{offset:010d} 00000 n \n" for offset in offsets[1:])
    content += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n"
    return content.encode("ascii")


def write_pdf(relative, title, subtitle, sections):
    path = ROOT / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(pdf_bytes(title, subtitle, sections))


def xml_text(value):
    return html.escape(str(value), quote=False)


def write_docx(relative, title, sections):
    path = ROOT / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    paragraphs = [
        f'<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>{xml_text(title)}</w:t></w:r></w:p>',
        '<w:p><w:r><w:rPr><w:i/></w:rPr><w:t>Synthetic Ascendra development fixture</w:t></w:r></w:p>',
    ]
    for heading, body in sections:
        paragraphs.append(f'<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>{xml_text(heading)}</w:t></w:r></w:p>')
        paragraphs.append(f'<w:p><w:r><w:t>{xml_text(body)}</w:t></w:r></w:p>')
    paragraphs.append('<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Fictional sample only. No real credentials or personal information.</w:t></w:r></w:p>')
    document = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{''.join(paragraphs)}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>'''
    styles = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:sz w:val="22"/><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style></w:styles>'''
    with ZipFile(path, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>''')
        archive.writestr("_rels/.rels", '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>''')
        archive.writestr("word/document.xml", document)
        archive.writestr("word/styles.xml", styles)
        archive.writestr("word/_rels/document.xml.rels", '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>''')


def write_pptx(relative, title, bullets):
    path = ROOT / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    texts = [title, "Synthetic Ascendra development fixture", *bullets]
    shapes = []
    for index, text in enumerate(texts):
        y = 500000 + index * 650000
        shapes.append(f'''<p:sp><p:nvSpPr><p:cNvPr id="{index + 2}" name="Text {index + 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="650000" y="{y}"/><a:ext cx="9000000" cy="500000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="{2800 if index == 0 else 1800}" b="{1 if index == 0 else 0}"/><a:t>{xml_text(text)}</a:t></a:r><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>''')
    slide = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>{''.join(shapes)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'''
    presentation = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst/><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500" type="wide"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'''
    with ZipFile(path, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>''')
        archive.writestr("_rels/.rels", '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>''')
        archive.writestr("ppt/presentation.xml", presentation)
        archive.writestr("ppt/_rels/presentation.xml.rels", '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>''')
        archive.writestr("ppt/slides/slide1.xml", slide)
        archive.writestr("ppt/slides/_rels/slide1.xml.rels", '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>''')


def write_legacy_office_files():
    course_docs = ROOT / "course-materials" / "documents"
    course_docs.mkdir(parents=True, exist_ok=True)
    doc_text = r'''{\rtf1\ansi\deff0{\fonttbl{\f0 Arial;}}\fs32\b ASCENDRA WORKPLACE LEARNING TEMPLATE\b0\par\fs22\par Synthetic development fixture\par\par Learning objective\par Describe one practical outcome and how it will be demonstrated.\par\par Practice\par Use the guide, workbook and reflection prompts to apply the skill.\par\par Notice: fictional sample content only.}'''
    (course_docs / "Workplace_Learning_Template.doc").write_text(doc_text, encoding="ascii")
    professional_docs = ROOT / "professional-documents"
    professional_docs.mkdir(parents=True, exist_ok=True)
    (professional_docs / "Demo_Professional_Resume.doc").write_text(doc_text, encoding="ascii")
    application_docs = ROOT / "organization-applications"
    application_docs.mkdir(parents=True, exist_ok=True)
    (application_docs / "Demo_Organization_Profile.doc").write_text(doc_text, encoding="ascii")
    ppt_text = '''<?xml version="1.0"?><Presentation xmlns="urn:schemas-microsoft-com:office:powerpoint"><Slide><Title>Facilitator Session Outline</Title><Subtitle>Synthetic development fixture</Subtitle><Bullet>Opening and learning objectives</Bullet><Bullet>Demonstration and guided practice</Bullet><Bullet>Reflection and next steps</Bullet><Notice>Fictional sample content only.</Notice></Slide></Presentation>'''
    (course_docs / "Facilitator_Session_Outline.ppt").write_text(ppt_text, encoding="utf-8")


def make_illustration(name, background, accent, extension):
    output = ROOT / "profile-images" / f"{name}.{extension}"
    output.parent.mkdir(parents=True, exist_ok=True)
    size = 512
    image = Image.new("RGB", (size, size), background)
    draw = ImageDraw.Draw(image)
    draw.ellipse((55, 35, 455, 435), fill=accent)
    draw.ellipse((177, 114, 335, 272), fill=(244, 219, 192))
    draw.rounded_rectangle((120, 270, 390, 560), radius=130, fill=(48, 58, 51))
    draw.arc((177, 175, 335, 290), 10, 170, fill=(85, 57, 45), width=8)
    draw.ellipse((218, 195, 229, 207), fill=(48, 42, 38))
    draw.ellipse((281, 195, 292, 207), fill=(48, 42, 38))
    if extension == "webp":
        image.save(output, "WEBP", quality=86, method=5)
    elif extension in ("jpg", "jpeg"):
        image.save(output, "JPEG", quality=88, optimize=True)
    else:
        image.save(output, "PNG", optimize=True)


def make_attachment_image(relative, title, background, accent, extension):
    output = ROOT / relative
    output.parent.mkdir(parents=True, exist_ok=True)
    image = Image.new("RGB", (1280, 800), background)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((65, 60, 1215, 740), radius=36, fill=(255, 255, 255))
    draw.rounded_rectangle((65, 60, 1215, 190), radius=36, fill=accent)
    draw.rectangle((65, 150, 1215, 190), fill=accent)
    draw.text((112, 105), title, fill=(255, 255, 255), stroke_width=0)
    draw.text((112, 260), "Synthetic sample attachment", fill=(35, 43, 38))
    draw.text((112, 330), "Example evidence for a fictional development workflow.", fill=(95, 103, 97))
    draw.rounded_rectangle((112, 420, 1165, 650), radius=24, fill=(241, 244, 237))
    draw.text((150, 470), "No real identity, account, or organization information.", fill=(67, 78, 69))
    if extension in ("jpg", "jpeg"):
        image.save(output, "JPEG", quality=88, optimize=True)
    else:
        image.save(output, "PNG", optimize=True)


def main():
    docs = [
        ("professional-documents/Demo_Professional_Resume.pdf", "Professional Profile", "Resume and experience summary", [("Summary", "A fictional learning professional with experience supporting workplace training and learner progress."), ("Experience", "Facilitated structured learning activities, coordinated sessions and documented outcomes."), ("Skills", "Communication, digital confidence, planning, collaboration and reflective practice.")]),
        ("professional-documents/Demo_Supporting_Evidence.pdf", "Supporting Evidence", "Professional development record", [("Development activity", "Completed a synthetic learning pathway in communication and digital workplace tools."), ("Evidence summary", "Includes a sample project reflection, development goals and facilitator observations.")]),
        ("professional-documents/Demo_Learning_Certificate.pdf", "Learning Certificate", "Certificate of participation", [("Awarded to", "Fictional Ascendra demo learner"), ("Programme", "Workplace Learning and Facilitation Foundations"), ("Credential status", "Synthetic sample only. Not an accredited or real qualification.")]),
        ("organization-applications/Demo_Organization_Application.pdf", "Organization Application", "Supporting organization profile", [("Purpose", "Fictional organization application attachment for review workflow demonstrations."), ("Programme", "Community learning, digital skills and professional development."), ("Review note", "All names, claims and registration details are fictional sample content.")]),
        ("competency-evidence/Demo_Competency_Evidence.pdf", "Competency Evidence", "Facilitation practice summary", [("Capability", "Planning and facilitating an inclusive learning activity."), ("Evidence", "A synthetic reflection describing preparation, delivery and feedback."), ("Reviewer note", "This file contains no real qualification or identity information.")]),
        ("support/Demo_Support_Attachment.pdf", "Support Case Attachment", "Example issue report", [("Issue", "A fictional learner reports a resource-viewing issue in a course."), ("Steps tried", "Refresh the course page, reopen the resource and review the browser connection."), ("Environment", "Synthetic local development fixture.")]),
        ("course-materials/documents/Workplace_Learning_Reference.pdf", "Workplace Learning Reference", "Facilitation, practice and reflection", [("Prepare", "Set a clear outcome, check learner needs and organize the learning materials."), ("Facilitate", "Explain the task, demonstrate a process and give learners time to practice."), ("Reflect", "Collect evidence, discuss progress and choose an achievable next step.")]),
    ]
    for asset in docs:
        write_pdf(*asset)

    for index, (title, objective, practice, checklist) in enumerate(SUPPLEMENTARY_GUIDES, 1):
        slug = (
            title.lower()
            .replace("&", "and")
            .replace("/", " ")
            .replace("-", " ")
            .replace(" ", "_")
        )
        write_pdf(
            f"course-materials/documents/Supplementary_{index:02d}_{slug}_Guide.pdf",
            title,
            "Synthetic Ascendra course guide",
            [
                ("Learning objective", objective),
                ("Practice activity", practice),
                ("Quality checklist", checklist),
                ("Development note", "All examples are fictional and intended only for local interface and learning-flow testing."),
            ],
        )

    write_docx("professional-documents/Demo_Professional_Resume.docx", "Professional Profile", [("Summary", "A fictional learning professional supporting workplace training and learner progress."), ("Experience", "Facilitation, session coordination, learner support and progress documentation."), ("Skills", "Communication, digital confidence, planning and collaboration.")])
    write_docx("organization-applications/Demo_Organization_Profile.docx", "Organization Profile", [("About", "A fictional organization delivering inclusive community learning."), ("Programmes", "Digital skills, career readiness and professional development."), ("Governance", "This sample includes no real registration or financial information.")])
    write_docx("course-materials/documents/Learner_Practice_Workbook.docx", "Learner Practice Workbook", [("Learning outcome", "Describe the skill and the situation where it will be used."), ("Practice", "Complete a guided activity, note the evidence and reflect on the result."), ("Action plan", "Choose one practice activity and a date to review progress.")])
    write_pptx("course-materials/documents/Facilitator_Session_Slides.pptx", "Facilitator Session", ["Set the learning outcome", "Demonstrate the process", "Guide learner practice", "Reflect and agree next steps"])
    write_legacy_office_files()

    make_illustration("avatar-01", (229, 237, 218), (179, 203, 164), "png")
    make_illustration("avatar-02", (245, 226, 219), (223, 167, 150), "jpg")
    make_illustration("avatar-03", (226, 232, 244), (169, 184, 218), "webp")
    make_attachment_image("organization-applications/Demo_Organization_Evidence.png", "Organization Evidence", (239, 243, 235), (78, 95, 74), "png")
    make_attachment_image("organization-applications/Demo_Organization_Registration.jpg", "Organization Registration Sample", (239, 243, 235), (78, 95, 74), "jpg")
    make_attachment_image("competency-evidence/Demo_Practice_Evidence.jpg", "Practice Evidence", (239, 243, 235), (78, 95, 74), "jpg")
    make_attachment_image("support/Demo_Support_Screenshot.png", "Example Support Screenshot", (239, 243, 235), (78, 95, 74), "png")
    make_attachment_image("professional-documents/Demo_Certificate_Scan.jpg", "Learning Certificate Sample", (239, 243, 235), (78, 95, 74), "jpg")
    make_attachment_image("professional-documents/Demo_Portfolio_Sample.png", "Portfolio Evidence Sample", (239, 243, 235), (78, 95, 74), "png")

    print("Synthetic Ascendra seed assets generated.")


if __name__ == "__main__":
    main()
