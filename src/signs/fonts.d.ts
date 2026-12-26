export type Font = {
    family: string;
    weight: number;
    file: string;
};
export type FontOptions = {
    base: string | URL;
    fontSet?: FontFaceSet;
};
type Face = 'Archivo Narrow' | 'Barlow Condensed' | 'Gothic A1' | 'Libre Baskerville' | 'Overpass' | 'Tinos' | 'Japanese' | 'Chinese';
export declare function label(value: string, face: Face, cap: number, sx?: number, tracking?: number): {
    kind: "text";
    value: string;
    size: number;
    sx: number;
    spacing: number;
    family: string;
    weight: number;
    fonts: {
        family: string;
        weight: number;
        file: string;
    }[];
    width: number;
};
export type TextRun = ReturnType<typeof label>;
export declare function load(fonts: Font[], { base, fontSet }: FontOptions): Promise<void>;
export declare function requireFonts(fonts: Font[], set?: FontFaceSet | undefined): void;
export {};
