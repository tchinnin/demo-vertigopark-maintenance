import { Office365UsersService } from "@/generated/services/Office365UsersService"
import type { GraphUser_V1 } from "@/generated/models/Office365UsersModel"
import { unwrap } from "./operation-result"

/** Office 365 Users connector — signed-in user's profile and photo. */
export const currentUserService = {
  async profile(): Promise<GraphUser_V1> {
    return unwrap(await Office365UsersService.MyProfile_V2("id,displayName,jobTitle,department"))
  },

  /**
   * Photo as a data URL, or `null` when the user has none (the connector answers with an error
   * in that case, which must not surface as a failure).
   */
  async photo(userId: string): Promise<string | null> {
    const result = await Office365UsersService.UserPhoto_V2(userId)
    if (!result.success || !result.data) return null
    return result.data.startsWith("data:") ? result.data : `data:image/jpeg;base64,${result.data}`
  },
}
