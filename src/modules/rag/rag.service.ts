import { EmbeddingService } from "./embedding.service";
import { IndexingService } from "./indexing.service";

export class RagService {
    private embedingService: EmbeddingService;
    private indexingService: IndexingService;

    constructor() {
        this.embedingService = new EmbeddingService();
        this.indexingService = new IndexingService();
    }

    async ingestStudentData() {
        return await this.indexingService.indexStudentData();

    } 
    async retieveRelevantStudentData(query: string) {
        
    }

    async queryanswer(query: string) { 
        try {
            const relevantstu = await this.retieveRelevantStudentData(query);


        }
        catch (error) {
            console.error("Error querying student data:", error);   
        }
         
    }

}


export default new RagService();