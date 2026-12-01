"""Penyimpanan berkas unggahan dan pengisian tabel data (M-02, FR-02, FR-11)."""
import shutil
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from backend.core.config import settings
from backend.models import (
    SNP,
    AnalysisLog,
    AssociationResult,
    Dataset,
    Genotype,
    Phenotype,
    Sample,
    VisualizationResult,
)
from pipeline.errors import ValidationError
from pipeline.validation import GenotypeData, PhenotypeData

GENOTYPE_EXT = (".vcf", ".vcf.gz")
PLINK_EXT = (".bed", ".bim", ".fam")
GENOTYPE_TYPES = ("vcf", "plink_bed")  # nilai datasets.file_type untuk berkas genotipe


def analysis_dir(analysis_id: int) -> Path:
    return settings.UPLOAD_DIR / f"analysis_{analysis_id}"


def is_plink(genotype_name: str | None) -> bool:
    return (genotype_name or "").lower().endswith(".bed")


def check_extensions(genotype_name: str, phenotype_name: str,
                     bim_name: str | None = None, fam_name: str | None = None) -> None:
    g, p = (genotype_name or "").lower(), (phenotype_name or "").lower()
    errors = []
    if g.endswith(".bed"):
        if not bim_name:
            errors.append("Berkas .bim belum diunggah; format PLINK biner membutuhkan .bed, .bim, dan .fam.")
        elif not bim_name.lower().endswith(".bim"):
            errors.append(f"Berkas '{bim_name}' pada field bim harus berformat .bim.")
        if not fam_name:
            errors.append("Berkas .fam belum diunggah; format PLINK biner membutuhkan .bed, .bim, dan .fam.")
        elif not fam_name.lower().endswith(".fam"):
            errors.append(f"Berkas '{fam_name}' pada field fam harus berformat .fam.")
    elif g.endswith((".bim", ".fam")):
        errors.append("Untuk format PLINK biner, unggah berkas .bed pada field genotipe, "
                      "lalu .bim dan .fam pada field bim dan fam.")
    elif not g.endswith(GENOTYPE_EXT):
        errors.append(f"Berkas genotipe '{genotype_name}' harus berformat .vcf, .vcf.gz, "
                      "atau PLINK biner (.bed + .bim + .fam).")
    if not p.endswith(".csv"):
        errors.append(f"Berkas fenotipe '{phenotype_name}' harus berformat .csv.")
    if errors:
        raise ValidationError("Format berkas tidak didukung.", errors)


def save_upload(upload: UploadFile, target: Path) -> None:
    # Berkas PLINK biner (.bed, .bim, .fam) bebas batas ukuran unggah (unlimited)
    name_lower = (upload.filename or "").lower()
    is_plink_file = name_lower.endswith(PLINK_EXT) or target.suffix.lower() in PLINK_EXT
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    written = 0
    with open(target, "wb") as out:
        while chunk := upload.file.read(1024 * 1024):
            written += len(chunk)
            if not is_plink_file and written > limit:
                raise ValidationError(
                    f"Ukuran berkas '{upload.filename}' melebihi batas {settings.MAX_UPLOAD_MB} MB."
                )
            out.write(chunk)
    if written == 0:
        raise ValidationError(f"Berkas '{upload.filename}' kosong.")


def clear_analysis_data(db: Session, analysis_id: int) -> None:
    """Menghapus data unggahan dan hasil lama milik satu analisis."""
    clear_results(db, analysis_id)
    ds_ids = select(Dataset.dataset_id).where(Dataset.analysis_id == analysis_id)
    sample_ids = select(Sample.sample_id).where(Sample.dataset_id.in_(ds_ids))
    db.execute(delete(Genotype).where(Genotype.sample_id.in_(sample_ids)), execution_options={"synchronize_session": False})
    db.execute(delete(Phenotype).where(Phenotype.sample_id.in_(sample_ids)), execution_options={"synchronize_session": False})
    db.execute(delete(SNP).where(SNP.dataset_id.in_(ds_ids)), execution_options={"synchronize_session": False})
    db.execute(delete(Sample).where(Sample.dataset_id.in_(ds_ids)), execution_options={"synchronize_session": False})
    db.execute(delete(Dataset).where(Dataset.analysis_id == analysis_id), execution_options={"synchronize_session": False})


def clear_results(db: Session, analysis_id: int) -> None:
    db.execute(delete(AssociationResult).where(AssociationResult.analysis_id == analysis_id), execution_options={"synchronize_session": False})
    db.execute(delete(VisualizationResult).where(VisualizationResult.analysis_id == analysis_id), execution_options={"synchronize_session": False})
    db.execute(delete(AnalysisLog).where(AnalysisLog.analysis_id == analysis_id), execution_options={"synchronize_session": False})


def store_datasets(
    db: Session,
    analysis_id: int,
    genotype_name: str,
    genotype_path: Path,
    phenotype_name: str,
    phenotype_path: Path,
    geno: GenotypeData,
    pheno: PhenotypeData,
    genotype_type: str = "vcf",
) -> dict:
    ds_geno = Dataset(
        analysis_id=analysis_id,
        file_name=genotype_name,
        file_type=genotype_type,
        file_path=str(genotype_path),
        validation_status="valid",
        sample_count=geno.n_samples,
        snp_count=geno.n_snps,
    )
    ds_pheno = Dataset(
        analysis_id=analysis_id,
        file_name=phenotype_name,
        file_type="phenotype_csv",
        file_path=str(phenotype_path),
        validation_status="valid",
        sample_count=len(pheno.samples),
        snp_count=0,
    )
    db.add_all([ds_geno, ds_pheno])
    db.flush()

    samples = [
        Sample(
            dataset_id=ds_geno.dataset_id,
            analysis_id=analysis_id,
            sample_code=s,
            variety=pheno.variety.get(s),
            passed_qc=True,
        )
        for s in geno.samples
    ]
    db.add_all(samples)
    snps = [
        SNP(
            dataset_id=ds_geno.dataset_id,
            analysis_id=analysis_id,
            variant_code=geno.ids[j],
            snp_code=geno.ids[j],
            chromosome=geno.chrom[j],
            position=geno.pos[j],
            ref_allele=geno.ref[j],
            alt_allele=geno.alt[j],
            passed_qc=True,
        )
        for j in range(geno.n_snps)
    ]
    db.add_all(snps)
    db.flush()

    sample_pk = {s.sample_code: s.sample_id for s in samples}
    genotype_stored = geno.n_samples * geno.n_snps <= settings.MAX_GENOTYPE_ROWS
    if genotype_stored:
        rows = []
        for i, s in enumerate(geno.samples):
            for j, snp in enumerate(snps):
                v = geno.dosage[i, j]
                rows.append({
                    "sample_id": sample_pk[s],
                    "snp_id": snp.snp_id,
                    "genotype_value": None if v != v else int(v),
                })
        db.execute(insert(Genotype), rows)

    pheno_rows = []
    for trait, values in pheno.traits.items():
        for idx, s in enumerate(pheno.samples):
            v = values[idx]
            pheno_rows.append({
                "sample_id": sample_pk[s],
                "analysis_id": analysis_id,
                "trait_name": trait,
                "phenotype_value": None if v != v else float(v),
            })
    db.execute(insert(Phenotype), pheno_rows)

    return {
        "genotipe": {
            "nama_berkas": genotype_name,
            "format": "PLINK biner" if genotype_type == "plink_bed" else "VCF",
            "jumlah_sampel": geno.n_samples,
            "jumlah_snp": geno.n_snps,
            "varian_dilewati": geno.skipped,
            "genotipe_disimpan_ke_tabel": genotype_stored,
        },
        "fenotipe": {
            "nama_berkas": phenotype_name,
            "jumlah_sampel": len(pheno.samples),
            "sifat_tersedia": pheno.trait_names,
            "kolom_diabaikan": pheno.ignored,
            "varietas_tercatat": len(pheno.variety),
        },
    }


def available_traits(db: Session, analysis_id: int) -> list[str]:
    stmt = (
        select(Phenotype.trait_name)
        .join(Sample, Sample.sample_id == Phenotype.sample_id)
        .join(Dataset, Dataset.dataset_id == Sample.dataset_id)
        .where(Dataset.analysis_id == analysis_id)
        .distinct()
    )
    return sorted(db.scalars(stmt).all())


def dataset_paths(db: Session, analysis_id: int) -> tuple[str | None, str | None]:
    rows = db.scalars(select(Dataset).where(Dataset.analysis_id == analysis_id)).all()
    geno = next((d.file_path for d in rows if d.file_type in GENOTYPE_TYPES), None)
    pheno = next((d.file_path for d in rows if d.file_type == "phenotype_csv"), None)
    return geno, pheno


def remove_dir(analysis_id: int) -> None:
    shutil.rmtree(analysis_dir(analysis_id), ignore_errors=True)
